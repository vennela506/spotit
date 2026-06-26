import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  getDoc,
  getDocs,
  query, 
  where, 
  orderBy, 
  onSnapshot,
  updateDoc,
  arrayUnion,
  increment
} from "firebase/firestore";
import { db, checkIfLocalFallback } from "./firebase";
import { UserNotification, Issue, IssueStatus } from "../types";
import firebaseConfig from "../../firebase-applet-config.json";

// Default public VAPID key for Firebase Cloud Messaging
// Replace with your real VAPID key in production
const DEFAULT_VAPID_KEY = "BDmO7qYt4uD16gJ3_h_qX9T9E9uA2w8X6e1w_zPzE4E8E8E8E8E8E8E8E8E8E8E8E8E8E8E8";

let messagingInstance: any = null;

// Initialize Messaging if supported
export async function initFcmMessaging() {
  if (checkIfLocalFallback()) return null;
  try {
    const supported = await isSupported();
    if (!supported) {
      console.warn("FCM is not supported in this browser context (e.g. private window or iframe sandbox).");
      return null;
    }
    
    // Lazy-load to avoid load-time problems in non-supporting platforms
    const app = initializeApp({
      apiKey: firebaseConfig.apiKey,
      authDomain: firebaseConfig.authDomain,
      projectId: firebaseConfig.projectId,
      storageBucket: firebaseConfig.storageBucket,
      messagingSenderId: firebaseConfig.messagingSenderId,
      appId: firebaseConfig.appId
    });
    
    messagingInstance = getMessaging(app);
    return messagingInstance;
  } catch (error) {
    console.warn("FCM Initialization failed gracefully:", error);
    return null;
  }
}

/**
 * Requests notification permission and retrieves the FCM Push Token.
 * Stores the token in Firestore for the user and saves it locally.
 */
export async function requestFcmToken(userId: string): Promise<string | null> {
  if (!userId) return null;
  
  // 1. Request Browser Permission
  if (typeof window === "undefined" || !("Notification" in window)) {
    console.warn("This browser does not support desktop notifications.");
    return null;
  }
  
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("Notification permission was denied by the user.");
      return null;
    }
    
    const messaging = await initFcmMessaging();
    if (!messaging) {
      // If native FCM is blocked, we will still allow local HTML5 notifications using fallback
      console.info("Using local Notification and real-time Firestore fallback instead of native FCM.");
      return "local_notification_channel";
    }
    
    // 2. Fetch the registration token
    const token = await getToken(messaging, {
      vapidKey: DEFAULT_VAPID_KEY
    });
    
    if (token) {
      console.log("FCM Token retrieved successfully:", token);
      
      // Save token to localStorage for quick lookup
      localStorage.setItem(`spotit_fcm_token_${userId}`, token);
      
      // Save token to user document in Firestore to enable backend targeted sends
      if (!checkIfLocalFallback()) {
        try {
          const userRef = doc(db, "users", userId);
          await updateDoc(userRef, {
            fcmTokens: arrayUnion(token),
            pushNotificationsEnabled: true
          });
        } catch (e) {
          console.warn("Could not save FCM Token to Firestore users collection:", e);
        }
      }
      return token;
    } else {
      console.warn("No registration token available. Request permission to generate one.");
      return null;
    }
  } catch (err) {
    console.warn("Failed to retrieve FCM Token (this is expected in some sandboxed environments):", err);
    return "local_notification_channel"; // Graceful fallback
  }
}

/**
 * Sets up a listener for foreground messages when the app is actively open.
 */
export function listenToForegroundFcmMessages(onMessageReceived: (payload: any) => void) {
  if (!messagingInstance) return () => {};
  
  try {
    return onMessage(messagingInstance, (payload) => {
      console.log("Foreground FCM message received:", payload);
      onMessageReceived(payload);
    });
  } catch (e) {
    console.warn("Failed to listen to foreground messages:", e);
    return () => {};
  }
}

/**
 * Triggers a notification to users who reported or confirmed/upvoted an issue.
 * Runs on status changes or verification escalations.
 */
export async function notifyUsersOnStatusUpdate(
  issue: Issue,
  newStatus: IssueStatus,
  notes: string,
  updatedByUserId: string
): Promise<void> {
  const reporterId = issue.reportedBy;
  const confirmers = issue.confirmedByUsers || [];
  
  // Set of all interested user IDs (Reporter + All Upvoters)
  const recipientIds = new Set<string>();
  if (reporterId) recipientIds.add(reporterId);
  confirmers.forEach(id => {
    if (id) recipientIds.add(id);
  });
  
  // Exclude the user who actually did the update (so you don't notify yourself)
  recipientIds.delete(updatedByUserId);
  
  if (recipientIds.size === 0) return;
  
  const nowStr = new Date().toISOString();
  
  // Notification texts based on the status change
  let title = `SpotIt Update: "${issue.title.substring(0, 30)}..."`;
  let body = `The issue status was updated to ${newStatus}.`;
  
  if (newStatus === "Verified") {
    title = `🚨 Issue Verified: "${issue.title.substring(0, 30)}..."`;
    body = `Great news! Community upvotes have verified this hazard. Local crews have been notified!`;
  } else if (newStatus === "In Progress") {
    title = `🛠️ Fix in Progress: "${issue.title.substring(0, 30)}..."`;
    body = notes || `A resolution team has been dispatched to address the problem.`;
  } else if (newStatus === "Resolved") {
    title = `✅ Hazard Resolved! "${issue.title.substring(0, 30)}..."`;
    body = notes || `This issue has been fully resolved! Spotter points have been distributed.`;
  }
  
  console.log(`Sending notifications to ${recipientIds.size} users for status update to ${newStatus}`);
  
  // Send notifications to all recipients
  for (const recipientId of recipientIds) {
    // 1. Create a persistent notification record in Firestore (or LocalStorage fallback)
    const notificationId = "notif_" + Math.random().toString(36).substring(2, 15);
    const notificationDoc: UserNotification = {
      id: notificationId,
      recipientId,
      title,
      body,
      issueId: issue.id,
      issueTitle: issue.title,
      status: newStatus,
      createdAt: nowStr,
      read: false,
      type: "status_update"
    };
    
    if (checkIfLocalFallback()) {
      const currentNotificationsRaw = localStorage.getItem(`spotit_local_notifications_${recipientId}`);
      const currentNotifications: UserNotification[] = currentNotificationsRaw ? JSON.parse(currentNotificationsRaw) : [];
      currentNotifications.unshift(notificationDoc);
      localStorage.setItem(`spotit_local_notifications_${recipientId}`, JSON.stringify(currentNotifications));
      
      // Dispatch a storage event so active tabs hear the notification
      window.dispatchEvent(new Event("storage"));
    } else {
      try {
        const notifRef = doc(collection(db, "notifications"), notificationId);
        await setDoc(notifRef, notificationDoc);
      } catch (e) {
        console.warn(`Could not save Firestore notification for user ${recipientId}:`, e);
      }
    }
    
    // 2. Trigger real HTML5 Desktop Notification if permission granted
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, {
          body: body,
          icon: "/assets/.aistudio/favicon.ico",
          tag: issue.id // Prevents duplications for the same issue
        });
      } catch (e) {
        console.warn("Could not fire standard desktop notification inside sandbox:", e);
      }
    }
  }
}

/**
 * Subscribes to real-time notification stream for a specific user.
 */
export function subscribeToUserNotifications(
  userId: string,
  onNotificationsUpdated: (notifications: UserNotification[]) => void
) {
  if (!userId) return () => {};
  
  if (checkIfLocalFallback()) {
    // Local storage polling/listening
    const fetchLocalNotifs = () => {
      const data = localStorage.getItem(`spotit_local_notifications_${userId}`);
      onNotificationsUpdated(data ? JSON.parse(data) : []);
    };
    
    fetchLocalNotifs();
    window.addEventListener("storage", fetchLocalNotifs);
    
    // Add a custom interval to act as local polling
    const interval = setInterval(fetchLocalNotifs, 1500);
    
    return () => {
      window.removeEventListener("storage", fetchLocalNotifs);
      clearInterval(interval);
    };
  }
  
  // Real Firestore real-time listener
  try {
    const notifCol = collection(db, "notifications");
    const q = query(
      notifCol,
      where("recipientId", "==", userId),
      orderBy("createdAt", "desc")
    );
    
    return onSnapshot(q, (snapshot) => {
      const notifications: UserNotification[] = [];
      snapshot.forEach((docSnap) => {
        notifications.push(docSnap.data() as UserNotification);
      });
      onNotificationsUpdated(notifications);
    }, (error) => {
      console.warn("Notification subscription error, falling back to local:", error);
    });
  } catch (error) {
    console.warn("Failed to subscribe to notifications, using local fallback:", error);
    return () => {};
  }
}

/**
 * Marks a notification as read.
 */
export async function markNotificationAsRead(userId: string, notificationId: string): Promise<void> {
  if (checkIfLocalFallback()) {
    const data = localStorage.getItem(`spotit_local_notifications_${userId}`);
    if (data) {
      const notifs: UserNotification[] = JSON.parse(data);
      const updated = notifs.map(n => n.id === notificationId ? { ...n, read: true } : n);
      localStorage.setItem(`spotit_local_notifications_${userId}`, JSON.stringify(updated));
      window.dispatchEvent(new Event("storage"));
    }
    return;
  }
  
  try {
    const notifRef = doc(db, "notifications", notificationId);
    await updateDoc(notifRef, { read: true });
  } catch (e) {
    console.warn("Could not mark notification as read in Firestore:", e);
  }
}

/**
 * Marks all notifications as read for a user.
 */
export async function markAllNotificationsAsRead(userId: string, notifications: UserNotification[]): Promise<void> {
  if (checkIfLocalFallback()) {
    const updated = notifications.map(n => ({ ...n, read: true }));
    localStorage.setItem(`spotit_local_notifications_${userId}`, JSON.stringify(updated));
    window.dispatchEvent(new Event("storage"));
    return;
  }
  
  try {
    for (const n of notifications) {
      if (!n.read) {
        const notifRef = doc(db, "notifications", n.id);
        await updateDoc(notifRef, { read: true });
      }
    }
  } catch (e) {
    console.warn("Could not mark all notifications as read in Firestore:", e);
  }
}
