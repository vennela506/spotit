import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  addDoc, 
  updateDoc, 
  query, 
  orderBy, 
  limit, 
  arrayUnion, 
  increment
} from "firebase/firestore";
import { db, checkIfLocalFallback, setLocalFallback } from "./firebase";
import { Issue, IssueStatus, UserProfile, StatusHistoryEntry, IssueComment } from "../types";
import { evaluateStatusEscalation, SCORE_RULES } from "./utils";
import { notifyUsersOnStatusUpdate } from "./notificationService";

// --- Local Storage Fallback Helpers ---

function getLocalUsers(): Record<string, UserProfile> {
  const data = localStorage.getItem("spotit_local_users");
  if (!data) {
    const initialUsers: Record<string, UserProfile> = {
      "user1": { id: "user1", displayName: "Ananya Rao", spotterScore: 180, issuesReported: 8, issuesConfirmed: 6 },
      "user2": { id: "user2", displayName: "Rahul Reddy", spotterScore: 110, issuesReported: 5, issuesConfirmed: 4 },
      "Carlos_S": { id: "Carlos_S", displayName: "Karthik Sharma", spotterScore: 75, issuesReported: 3, issuesConfirmed: 3 },
      "Elena_R": { id: "Elena_R", displayName: "Priya Naidu", spotterScore: 50, issuesReported: 2, issuesConfirmed: 2 }
    };
    localStorage.setItem("spotit_local_users", JSON.stringify(initialUsers));
    return initialUsers;
  }
  return JSON.parse(data);
}

function saveLocalUsers(users: Record<string, UserProfile>) {
  localStorage.setItem("spotit_local_users", JSON.stringify(users));
}

function getLocalUserProfile(userId: string, preferredName?: string): UserProfile {
  const users = getLocalUsers();
  if (users[userId]) {
    return users[userId];
  }
  const defaultProfile: UserProfile = {
    id: userId,
    displayName: preferredName || `Spotter #${userId.substring(0, 4)}`,
    spotterScore: 0,
    issuesReported: 0,
    issuesConfirmed: 0
  };
  users[userId] = defaultProfile;
  saveLocalUsers(users);
  return defaultProfile;
}

function updateLocalUserProfileName(userId: string, displayName: string): void {
  const users = getLocalUsers();
  const user = getLocalUserProfile(userId);
  user.displayName = displayName;
  users[userId] = user;
  saveLocalUsers(users);
}

function getLocalTopSpotters(limitCount: number): UserProfile[] {
  const users = getLocalUsers();
  return Object.values(users)
    .sort((a, b) => b.spotterScore - a.spotterScore)
    .slice(0, limitCount);
}

function getLocalIssues(): Record<string, Issue> {
  const data = localStorage.getItem("spotit_local_issues");
  if (!data) {
    const initialIssues: Record<string, Issue> = {
      "issue_1": {
        id: "issue_1",
        title: "Deep pothole on Outer Ring Road, Bengaluru",
        description: "Large pothole in the left lane near Bellandur flyover, extremely dangerous for two-wheelers and cars. Needs urgent patching.",
        category: "Pothole",
        severity: "High",
        severityReason: "Hazardous to two-wheelers, near high traffic tech park corridor",
        photoUrl: "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&w=600&q=80",
        lat: 12.9279,
        lng: 77.6801,
        status: "Reported",
        confirmations: 3,
        confirmedByUsers: ["user1", "user2", "Carlos_S"],
        reportedBy: "user2",
        reportedByDisplayName: "Rahul Reddy",
        createdAt: new Date(Date.now() - 3 * 3600000).toISOString(),
        updatedAt: new Date(Date.now() - 3 * 3600000).toISOString(),
        statusHistory: [
          {
            status: "Reported",
            timestamp: new Date(Date.now() - 3 * 3600000).toISOString(),
            updatedBy: "user2",
            notes: "Issue reported to SpotIt."
          }
        ],
        comments: [
          {
            id: "comment_1",
            userId: "Carlos_S",
            userDisplayName: "Karthik Sharma",
            comment: "Just rode past this on my bike. Swerved to avoid it. Super dangerous!",
            createdAt: new Date(Date.now() - 2 * 3600000).toISOString()
          }
        ]
      },
      "issue_2": {
        id: "issue_2",
        title: "Broken Streetlight near Connaught Place, New Delhi",
        description: "Streetlight completely dead on Radial Road 4, making the pedestrian crossing near the metro exit extremely dark and unsafe after dark.",
        category: "Streetlight",
        severity: "Medium",
        severityReason: "Decreases pedestrian safety after dark near a busy public transit hub",
        photoUrl: "https://images.unsplash.com/photo-1509021436665-8f07dbf5bf1d?auto=format&fit=crop&w=600&q=80",
        lat: 28.6304,
        lng: 77.2177,
        status: "In Progress",
        confirmations: 5,
        confirmedByUsers: ["user1", "user2", "Carlos_S", "Elena_R", "user4"],
        reportedBy: "Carlos_S",
        reportedByDisplayName: "Karthik Sharma",
        createdAt: new Date(Date.now() - 24 * 3600000).toISOString(),
        updatedAt: new Date(Date.now() - 12 * 3600000).toISOString(),
        statusHistory: [
          {
            status: "Reported",
            timestamp: new Date(Date.now() - 24 * 3600000).toISOString(),
            updatedBy: "Carlos_S",
            notes: "Reported."
          },
          {
            status: "Verified",
            timestamp: new Date(Date.now() - 18 * 3600000).toISOString(),
            updatedBy: "Community Escalation",
            notes: "Community verified with 4 spotter confirmations!"
          },
          {
            status: "In Progress",
            timestamp: new Date(Date.now() - 12 * 3600000).toISOString(),
            updatedBy: "user1",
            notes: "Municipal electrical team has dispatched a team to replace the bulb."
          }
        ],
        comments: [
          {
            id: "comment_2",
            userId: "user1",
            userDisplayName: "Ananya Rao",
            comment: "Municipal utility team marked this as active on their public registry.",
            createdAt: new Date(Date.now() - 11 * 3600000).toISOString()
          }
        ]
      },
      "issue_3": {
        id: "issue_3",
        title: "Sidewalk Garbage Pileup near JM Road, Pune",
        description: "Commercial and plastic waste accumulating on the footpath near Sambhaji Park. Blocking pedestrian traffic and causing unhygienic conditions.",
        category: "Waste Management",
        severity: "Critical",
        severityReason: "Foul odor, blocking the sidewalk and pedestrian path",
        photoUrl: "https://images.unsplash.com/photo-1542013936693-8848e574047a?auto=format&fit=crop&w=600&q=80",
        lat: 18.5236,
        lng: 73.8478,
        status: "Resolved",
        confirmations: 6,
        confirmedByUsers: ["user1", "user2", "Carlos_S", "Elena_R", "user3", "user4"],
        reportedBy: "Elena_R",
        reportedByDisplayName: "Priya Naidu",
        createdAt: new Date(Date.now() - 48 * 3600000).toISOString(),
        updatedAt: new Date(Date.now() - 6 * 3600000).toISOString(),
        afterPhotoUrl: "https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&w=600&q=80",
        statusHistory: [
          {
            status: "Reported",
            timestamp: new Date(Date.now() - 48 * 3600000).toISOString(),
            updatedBy: "Elena_R",
            notes: "Reported to city."
          },
          {
            status: "Verified",
            timestamp: new Date(Date.now() - 42 * 3600000).toISOString(),
            updatedBy: "Community Escalation",
            notes: "Community verified with 5 spotter confirmations!"
          },
          {
            status: "In Progress",
            timestamp: new Date(Date.now() - 24 * 3600000).toISOString(),
            updatedBy: "user2",
            notes: "Sanitation department has sent a loader and cleared the primary pile."
          },
          {
            status: "Resolved",
            timestamp: new Date(Date.now() - 6 * 3600000).toISOString(),
            updatedBy: "Elena_R",
            notes: "All cleared! Sidewalk is fully clean and open."
          }
        ],
        comments: [
          {
            id: "comment_3",
            userId: "Elena_R",
            userDisplayName: "Priya Naidu",
            comment: "The sanitation crew did a fantastic job, completely clean now.",
            createdAt: new Date(Date.now() - 5 * 3600000).toISOString()
          }
        ]
      }
    };
    localStorage.setItem("spotit_local_issues", JSON.stringify(initialIssues));
    return initialIssues;
  }
  return JSON.parse(data);
}

function saveLocalIssues(issues: Record<string, Issue>) {
  localStorage.setItem("spotit_local_issues", JSON.stringify(issues));
}

function fetchLocalIssues(): Issue[] {
  const issues = getLocalIssues();
  return Object.values(issues).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function reportLocalIssue(
  issueData: Omit<Issue, "id" | "createdAt" | "updatedAt" | "status" | "confirmations" | "confirmedByUsers" | "statusHistory">
): string {
  const issues = getLocalIssues();
  const nowStr = new Date().toISOString();
  const issueId = "issue_" + Math.random().toString(36).substring(2, 15);

  const initialHistory: StatusHistoryEntry = {
    status: "Reported",
    timestamp: nowStr,
    updatedBy: issueData.reportedBy,
    notes: "Issue reported to SpotIt."
  };

  const newIssue: Issue = {
    ...issueData,
    id: issueId,
    status: "Reported",
    confirmations: 1,
    confirmedByUsers: [issueData.reportedBy],
    createdAt: nowStr,
    updatedAt: nowStr,
    statusHistory: [initialHistory],
    comments: []
  };

  issues[issueId] = newIssue;
  saveLocalIssues(issues);

  // Update points
  const users = getLocalUsers();
  const user = getLocalUserProfile(issueData.reportedBy);
  user.spotterScore += SCORE_RULES.REPORT_CREATED;
  user.issuesReported += 1;
  users[issueData.reportedBy] = user;
  saveLocalUsers(users);

  return issueId;
}

function confirmLocalExistingIssue(issueId: string, userId: string): void {
  const issues = getLocalIssues();
  const issue = issues[issueId];
  if (!issue) {
    throw new Error("Issue does not exist");
  }

  if (issue.confirmedByUsers && issue.confirmedByUsers.includes(userId)) {
    throw new Error("You have already confirmed spotting this issue!");
  }

  const newConfirmations = (issue.confirmations || 0) + 1;
  const newConfirmedByUsers = [...(issue.confirmedByUsers || []), userId];
  
  const currentStatus = issue.status;
  const nextStatus = evaluateStatusEscalation(currentStatus, newConfirmations);
  
  const nowStr = new Date().toISOString();
  const updatedHistory = [...(issue.statusHistory || [])];

  if (nextStatus !== currentStatus) {
    updatedHistory.push({
      status: nextStatus,
      timestamp: nowStr,
      updatedBy: "Community Escalation",
      notes: `Community verified with ${newConfirmations} spotter confirmations!`
    });

    const users = getLocalUsers();
    const reporter = getLocalUserProfile(issue.reportedBy);
    reporter.spotterScore += SCORE_RULES.REPORT_VERIFIED_BONUS;
    users[issue.reportedBy] = reporter;
    saveLocalUsers(users);
  }

  issue.confirmations = newConfirmations;
  issue.confirmedByUsers = newConfirmedByUsers;
  issue.status = nextStatus;
  issue.statusHistory = updatedHistory;
  issue.updatedAt = nowStr;
  issues[issueId] = issue;
  saveLocalIssues(issues);

  if (nextStatus !== currentStatus) {
    notifyUsersOnStatusUpdate(
      issue,
      nextStatus,
      `Community verified with ${newConfirmations} spotter confirmations!`,
      "Community Escalation"
    ).catch((e) => console.error("Local notify failed:", e));
  }

  const users = getLocalUsers();
  const confirmer = getLocalUserProfile(userId);
  confirmer.spotterScore += SCORE_RULES.ISSUE_CONFIRMED;
  confirmer.issuesConfirmed += 1;
  users[userId] = confirmer;
  saveLocalUsers(users);
}

function updateLocalIssueStatusAndHistory(
  issueId: string,
  userId: string,
  newStatus: IssueStatus,
  notes?: string,
  afterPhotoUrl?: string
): void {
  const issues = getLocalIssues();
  const issue = issues[issueId];
  if (!issue) {
    throw new Error("Issue does not exist");
  }

  const nowStr = new Date().toISOString();
  const updatedHistory = [...(issue.statusHistory || [])];
  updatedHistory.push({
    status: newStatus,
    timestamp: nowStr,
    updatedBy: userId,
    notes: notes || `Status updated to ${newStatus}`,
    afterPhotoUrl: afterPhotoUrl
  });

  issue.status = newStatus;
  issue.statusHistory = updatedHistory;
  issue.updatedAt = nowStr;
  if (afterPhotoUrl) {
    issue.afterPhotoUrl = afterPhotoUrl;
  }

  issues[issueId] = issue;
  saveLocalIssues(issues);

  notifyUsersOnStatusUpdate(
    issue,
    newStatus,
    notes || `Status updated to ${newStatus}`,
    userId
  ).catch((e) => console.error("Local status notify failed:", e));

  if (newStatus === "Resolved") {
    const users = getLocalUsers();
    
    const reporter = getLocalUserProfile(issue.reportedBy);
    reporter.spotterScore += SCORE_RULES.ISSUE_RESOLVED_REPORTER;
    users[issue.reportedBy] = reporter;

    if (issue.confirmedByUsers) {
      for (const confirmerId of issue.confirmedByUsers) {
        if (confirmerId !== issue.reportedBy) {
          const confirmer = getLocalUserProfile(confirmerId);
          confirmer.spotterScore += SCORE_RULES.ISSUE_RESOLVED_CONFIRMER;
          users[confirmerId] = confirmer;
        }
      }
    }
    saveLocalUsers(users);
  }
}

function addLocalComment(
  issueId: string,
  userId: string,
  userDisplayName: string,
  commentText: string
): void {
  const issues = getLocalIssues();
  const issue = issues[issueId];
  if (!issue) {
    throw new Error("Issue does not exist");
  }

  const newComment: IssueComment = {
    id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    userId,
    userDisplayName,
    comment: commentText,
    createdAt: new Date().toISOString()
  };

  issue.comments = [...(issue.comments || []), newComment];
  issues[issueId] = issue;
  saveLocalIssues(issues);
}


// --- Public API with Fallback Wrappers ---

export async function getOrCreateUserProfile(userId: string, preferredName?: string): Promise<UserProfile> {
  if (checkIfLocalFallback()) {
    return getLocalUserProfile(userId, preferredName);
  }
  try {
    const userRef = doc(db, "users", userId);
    const docSnap = await getDoc(userRef);

    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    } else {
      const defaultProfile: UserProfile = {
        id: userId,
        displayName: preferredName || `Spotter #${userId.substring(0, 4)}`,
        spotterScore: 0,
        issuesReported: 0,
        issuesConfirmed: 0
      };
      await setDoc(userRef, defaultProfile);
      return defaultProfile;
    }
  } catch (error) {
    console.warn("getOrCreateUserProfile Firestore error, falling back:", error);
    setLocalFallback(true);
    return getLocalUserProfile(userId, preferredName);
  }
}

export async function updateUserProfileName(userId: string, displayName: string): Promise<void> {
  if (checkIfLocalFallback()) {
    return updateLocalUserProfileName(userId, displayName);
  }
  try {
    const userRef = doc(db, "users", userId);
    await updateDoc(userRef, { displayName });
  } catch (error) {
    console.warn("updateUserProfileName Firestore error, falling back:", error);
    setLocalFallback(true);
    return updateLocalUserProfileName(userId, displayName);
  }
}

export async function getTopSpotters(limitCount: number = 5): Promise<UserProfile[]> {
  if (checkIfLocalFallback()) {
    return getLocalTopSpotters(limitCount);
  }
  try {
    const usersCol = collection(db, "users");
    const q = query(usersCol, orderBy("spotterScore", "desc"), limit(limitCount));
    const querySnapshot = await getDocs(q);
    const spotters: UserProfile[] = [];
    querySnapshot.forEach((doc) => {
      spotters.push(doc.data() as UserProfile);
    });
    return spotters;
  } catch (error) {
    console.warn("getTopSpotters Firestore error, falling back:", error);
    setLocalFallback(true);
    return getLocalTopSpotters(limitCount);
  }
}

export async function reportIssue(
  issueData: Omit<Issue, "id" | "createdAt" | "updatedAt" | "status" | "confirmations" | "confirmedByUsers" | "statusHistory">
): Promise<string> {
  if (checkIfLocalFallback()) {
    return reportLocalIssue(issueData);
  }
  try {
    const issuesCol = collection(db, "issues");
    const nowStr = new Date().toISOString();

    const initialHistory: StatusHistoryEntry = {
      status: "Reported",
      timestamp: nowStr,
      updatedBy: issueData.reportedBy,
      notes: "Issue reported to SpotIt."
    };

    const newIssue: Omit<Issue, "id"> = {
      ...issueData,
      status: "Reported",
      confirmations: 1,
      confirmedByUsers: [issueData.reportedBy],
      createdAt: nowStr,
      updatedAt: nowStr,
      statusHistory: [initialHistory],
      comments: []
    };

    const docRef = await addDoc(issuesCol, newIssue);
    
    const userRef = doc(db, "users", issueData.reportedBy);
    await updateDoc(userRef, {
      spotterScore: increment(SCORE_RULES.REPORT_CREATED),
      issuesReported: increment(1)
    });

    return docRef.id;
  } catch (error) {
    console.warn("reportIssue Firestore error, falling back:", error);
    setLocalFallback(true);
    return reportLocalIssue(issueData);
  }
}

export async function fetchAllIssues(): Promise<Issue[]> {
  if (checkIfLocalFallback()) {
    return fetchLocalIssues();
  }
  try {
    const issuesCol = collection(db, "issues");
    const querySnapshot = await getDocs(issuesCol);
    const issues: Issue[] = [];
    querySnapshot.forEach((docSnap) => {
      issues.push({
        id: docSnap.id,
        ...docSnap.data()
      } as Issue);
    });
    return issues.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    console.warn("fetchAllIssues Firestore error, falling back:", error);
    setLocalFallback(true);
    return fetchLocalIssues();
  }
}

export async function confirmExistingIssue(issueId: string, userId: string): Promise<void> {
  if (checkIfLocalFallback()) {
    return confirmLocalExistingIssue(issueId, userId);
  }
  try {
    const issueRef = doc(db, "issues", issueId);
    const docSnap = await getDoc(issueRef);

    if (!docSnap.exists()) {
      throw new Error("Issue does not exist");
    }

    const issue = docSnap.data() as Issue;
    
    if (issue.confirmedByUsers && issue.confirmedByUsers.includes(userId)) {
      throw new Error("You have already confirmed spotting this issue!");
    }

    const newConfirmations = (issue.confirmations || 0) + 1;
    const newConfirmedByUsers = [...(issue.confirmedByUsers || []), userId];
    
    const currentStatus = issue.status;
    const nextStatus = evaluateStatusEscalation(currentStatus, newConfirmations);
    
    const nowStr = new Date().toISOString();
    const updatedHistory = [...(issue.statusHistory || [])];

    if (nextStatus !== currentStatus) {
      updatedHistory.push({
        status: nextStatus,
        timestamp: nowStr,
        updatedBy: "Community Escalation",
        notes: `Community verified with ${newConfirmations} spotter confirmations!`
      });

      const reporterRef = doc(db, "users", issue.reportedBy);
      await updateDoc(reporterRef, {
        spotterScore: increment(SCORE_RULES.REPORT_VERIFIED_BONUS)
      });
    }

    await updateDoc(issueRef, {
      confirmations: newConfirmations,
      confirmedByUsers: newConfirmedByUsers,
      status: nextStatus,
      statusHistory: updatedHistory,
      updatedAt: nowStr
    });

    if (nextStatus !== currentStatus) {
      const updatedIssue = {
        ...issue,
        id: issueId,
        status: nextStatus,
        confirmations: newConfirmations,
        confirmedByUsers: newConfirmedByUsers
      };
      notifyUsersOnStatusUpdate(
        updatedIssue,
        nextStatus,
        `Community verified with ${newConfirmations} spotter confirmations!`,
        "Community Escalation"
      ).catch((e) => console.error("Firestore notify failed:", e));
    }

    const userRef = doc(db, "users", userId);
    await updateDoc(userRef, {
      spotterScore: increment(SCORE_RULES.ISSUE_CONFIRMED),
      issuesConfirmed: increment(1)
    });
  } catch (error) {
    console.warn("confirmExistingIssue Firestore error, falling back:", error);
    setLocalFallback(true);
    return confirmLocalExistingIssue(issueId, userId);
  }
}

export async function updateIssueStatusAndHistory(
  issueId: string,
  userId: string,
  newStatus: IssueStatus,
  notes?: string,
  afterPhotoUrl?: string
): Promise<void> {
  if (checkIfLocalFallback()) {
    return updateLocalIssueStatusAndHistory(issueId, userId, newStatus, notes, afterPhotoUrl);
  }
  try {
    const issueRef = doc(db, "issues", issueId);
    const docSnap = await getDoc(issueRef);

    if (!docSnap.exists()) {
      throw new Error("Issue does not exist");
    }

    const issue = docSnap.data() as Issue;
    const nowStr = new Date().toISOString();
    
    const updatedHistory = [...(issue.statusHistory || [])];
    updatedHistory.push({
      status: newStatus,
      timestamp: nowStr,
      updatedBy: userId,
      notes: notes || `Status updated to ${newStatus}`,
      afterPhotoUrl: afterPhotoUrl
    });

    const updatePayload: any = {
      status: newStatus,
      statusHistory: updatedHistory,
      updatedAt: nowStr
    };

    if (afterPhotoUrl) {
      updatePayload.afterPhotoUrl = afterPhotoUrl;
    }

    await updateDoc(issueRef, updatePayload);

    const updatedIssue = {
      ...issue,
      id: issueId,
      status: newStatus,
      statusHistory: updatedHistory,
      updatedAt: nowStr
    };
    notifyUsersOnStatusUpdate(
      updatedIssue,
      newStatus,
      notes || `Status updated to ${newStatus}`,
      userId
    ).catch((e) => console.error("Firestore status notify failed:", e));

    if (newStatus === "Resolved") {
      try {
        const reporterRef = doc(db, "users", issue.reportedBy);
        await updateDoc(reporterRef, {
          spotterScore: increment(SCORE_RULES.ISSUE_RESOLVED_REPORTER)
        });

        if (issue.confirmedByUsers) {
          for (const confirmerId of issue.confirmedByUsers) {
            if (confirmerId !== issue.reportedBy) {
              const confirmerRef = doc(db, "users", confirmerId);
              await updateDoc(confirmerRef, {
                spotterScore: increment(SCORE_RULES.ISSUE_RESOLVED_CONFIRMER)
              });
            }
          }
        }
      } catch (e) {
        console.error("Failed to distribute resolver points:", e);
      }
    }
  } catch (error) {
    console.warn("updateIssueStatusAndHistory Firestore error, falling back:", error);
    setLocalFallback(true);
    return updateLocalIssueStatusAndHistory(issueId, userId, newStatus, notes, afterPhotoUrl);
  }
}

export async function addComment(
  issueId: string,
  userId: string,
  userDisplayName: string,
  commentText: string
): Promise<void> {
  if (checkIfLocalFallback()) {
    return addLocalComment(issueId, userId, userDisplayName, commentText);
  }
  try {
    const issueRef = doc(db, "issues", issueId);
    
    const newComment: IssueComment = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      userDisplayName,
      comment: commentText,
      createdAt: new Date().toISOString()
    };

    await updateDoc(issueRef, {
      comments: arrayUnion(newComment)
    });
  } catch (error) {
    console.warn("addComment Firestore error, falling back:", error);
    setLocalFallback(true);
    return addLocalComment(issueId, userId, userDisplayName, commentText);
  }
}
