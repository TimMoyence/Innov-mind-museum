export { renderEmailLayout, type EmailLayoutInput } from './layout';
export { buildAccountExistsEmail, type AccountExistsEmailInput } from './account-exists.template';
export { buildVerifyEmail, type VerifyEmailInput } from './verify-email.template';
export { buildResetPasswordEmail, type ResetPasswordEmailInput } from './reset-password.template';
export { buildChangeEmailEmail, type ChangeEmailEmailInput } from './change-email.template';
export {
  buildSupportContactEmail,
  type SupportContactEmailInput,
} from './support-contact.template';
export { buildB2bLeadEmail, type B2bLeadEmailInput } from './b2b-lead.template';
export {
  buildReviewModerationEmail,
  REVIEW_LOCALES,
  type ReviewModerationEmailInput,
  type ReviewStatus,
} from './review-moderation.template';
