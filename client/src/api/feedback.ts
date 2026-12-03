import { API_ROUTES } from '@feedback/shared';
import type {
  Feedback,
  FeedbackListResponse,
  SubmitFeedbackRequest,
  SubmitFeedbackResponse,
} from '@feedback/shared';
import { apiRequest } from './http';
import type { CallOptions } from './issues';

export const submitFeedback = (body: SubmitFeedbackRequest, options: CallOptions = {}): Promise<SubmitFeedbackResponse> =>
  apiRequest<SubmitFeedbackResponse>(API_ROUTES.FEEDBACK, { ...options, method: 'POST', body });

export const fetchIssueFeedback = async (issueId: number, options: CallOptions = {}): Promise<Feedback[]> =>
  (await apiRequest<FeedbackListResponse>(`${API_ROUTES.FEEDBACK}/${issueId}`, options)).feedback;
