import {
  renderInternalNotification,
  type InternalNotificationInput,
} from './internal-notification';

export interface B2bLeadEmailInput extends InternalNotificationInput {
  museum: string;
  role: string;
}

export const buildB2bLeadEmail = (input: B2bLeadEmailInput): string =>
  renderInternalNotification(input, {
    heading: 'New B2B lead',
    intro: 'A new B2B lead just landed via the museum pitch page.',
    preheader: `${input.museum} via the public B2B pitch form`,
    footerNote: 'Internal notification — do not forward outside the team.',
    leadingFields: [
      ['Museum', input.museum],
      ['Role', input.role],
    ],
  });
