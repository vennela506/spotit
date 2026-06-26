// Service Worker for Firebase Cloud Messaging
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js");

// Initialize the Firebase app in the service worker
// Note: These values are placeholders for default worker initialization,
// the client will register the worker with appropriate parameters if needed.
firebase.initializeApp({
  messagingSenderId: "804606945899" // Matching sender ID from firebase-applet-config.json
});

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  console.log("[firebase-messaging-sw.js] Received background message ", payload);
  
  const notificationTitle = payload.notification?.title || "SpotIt Update";
  const notificationOptions = {
    body: payload.notification?.body || "A civic issue has been updated.",
    icon: "/assets/.aistudio/favicon.ico" || "/favicon.ico",
    data: payload.data
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
