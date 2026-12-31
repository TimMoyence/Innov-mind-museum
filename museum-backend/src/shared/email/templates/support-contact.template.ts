import {
  renderInternalNotification,
  type InternalNotificationInput,
} from './internal-notification';

export type SupportContactEmailInput = InternalNotificationInput;

export const buildSupportContactEmail = (input: SupportContactEmailInput): string =>
  renderInternalNotification(input, {
    heading: 'New support contact',
    intro: 'A new contact request just landed in the public support form.',
    preheader: `${input.name} via the public contact form`,
    footerNote: 'Internal notification — do not forward outside the support team.',
  });
