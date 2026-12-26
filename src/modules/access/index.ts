// Server-side surface of the Access module (Stage 14). Pure pieces are imported from their files.
export { AccessError, type AccessErrorCode } from "./errors";
export {
  closeOpportunity,
  createOpportunity,
  getOpportunityForCreator,
  getOpportunityForStaff,
  listBrands,
  listOpportunitiesForCreator,
  listOpportunitiesForStaff,
  listSavedForCreator,
  updateOpportunity,
  type CreatorAvailability,
  type CreatorOpportunityView,
  type StaffOpportunityRow,
} from "./opportunity-service";
export {
  cancelAccessRequest,
  completeAccessRequest,
  decideAccessRequest,
  expireAccessRequests,
  listRequestsForCreator,
  requestAccess,
  type CreatorRequestView,
} from "./request-service";
export {
  countPendingRequests,
  getRequestForStaff,
  listRequestsForStaff,
  type StaffRequestDetail,
  type StaffRequestRow,
} from "./staff-views";
export {
  askForInformation,
  listRequestMessages,
  listRequestMessagesForCreator,
  replyToRequest,
  startRequestReview,
  type RequestMessageView,
} from "./review-service";
export { saveOpportunity, unsaveOpportunity } from "./saved-service";
export { cancelPendingAccessRequests, eraseAccessRequests } from "./erasure";
