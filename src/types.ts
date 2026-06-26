export type IssueCategory =
  | "Pothole"
  | "Water Leakage"
  | "Streetlight"
  | "Waste Management"
  | "Public Infrastructure"
  | "Other";

export type IssueSeverity = "Low" | "Medium" | "High" | "Critical";

export type IssueStatus = "Reported" | "Verified" | "In Progress" | "Resolved";

export interface StatusHistoryEntry {
  status: IssueStatus;
  timestamp: string;
  updatedBy: string;
  notes?: string;
  afterPhotoUrl?: string;
}

export interface IssueComment {
  id: string;
  userId: string;
  userDisplayName: string;
  comment: string;
  createdAt: string;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  category: IssueCategory;
  severity: IssueSeverity;
  severityReason: string;
  photoUrl: string; // Base64 data URI or Firestore storage url
  afterPhotoUrl?: string;
  lat: number;
  lng: number;
  status: IssueStatus;
  confirmations: number;
  confirmedByUsers: string[]; // List of user IDs who have upvoted/confirmed
  reportedBy: string; // User ID
  reportedByDisplayName?: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
  comments?: IssueComment[];
}

export interface UserProfile {
  id: string;
  displayName: string;
  spotterScore: number;
  issuesReported: number;
  issuesConfirmed: number;
}

export interface UserNotification {
  id: string;
  recipientId: string;
  title: string;
  body: string;
  issueId: string;
  issueTitle: string;
  status: IssueStatus;
  createdAt: string;
  read: boolean;
  type: "status_update";
}

