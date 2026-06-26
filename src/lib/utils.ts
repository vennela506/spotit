import { Issue, IssueStatus } from "../types";

/**
 * Calculates the geodetic distance between two coordinates in meters using the Haversine formula.
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // radius of Earth in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Finds list of active issues within 100 meters of the given coordinate to prevent duplicates.
 */
export function findNearbyDuplicates(
  lat: number,
  lng: number,
  allIssues: Issue[],
  radiusMeters: number = 100
): Issue[] {
  // Only search issues that are not resolved yet (active problems)
  return allIssues.filter((issue) => {
    if (issue.status === "Resolved") return false;
    const distance = haversineDistance(lat, lng, issue.lat, issue.lng);
    return distance <= radiusMeters;
  });
}

/**
 * Evaluates the next status of an issue based on confirmations.
 * Escalates from 'Reported' to 'Verified' once confirmations hit 5+.
 */
export function evaluateStatusEscalation(
  currentStatus: IssueStatus,
  confirmations: number
): IssueStatus {
  if (currentStatus === "Reported" && confirmations >= 5) {
    return "Verified";
  }
  return currentStatus;
}

/**
 * Point values awarded for civic actions.
 */
export const SCORE_RULES = {
  REPORT_CREATED: 10,       // Points for reporting a new issue
  ISSUE_CONFIRMED: 5,       // Points for upvoting/confirming an existing issue
  REPORT_VERIFIED_BONUS: 15, // Bonus points for reporter when issue reaches 'Verified'
  ISSUE_RESOLVED_REPORTER: 25, // Points for reporter when issue gets resolved
  ISSUE_RESOLVED_CONFIRMER: 15 // Points for any confirmer when issue gets resolved
};

/**
 * Formats timestamps nicely for humans.
 */
export function formatDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (e) {
    return "Recently";
  }
}
