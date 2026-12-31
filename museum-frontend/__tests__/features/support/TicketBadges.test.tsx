import '../../helpers/test-utils';
import { render, screen } from '@testing-library/react-native';

import { TicketBadges } from '@/features/support/ui/TicketBadges';

describe('TicketBadges', () => {
  it('names the status and the priority of the ticket', () => {
    render(<TicketBadges status="in_progress" priority="high" />);

    expect(screen.getByText('tickets.statusInProgress')).toBeTruthy();
    expect(screen.getByText('tickets.priorityHigh')).toBeTruthy();
  });
});
