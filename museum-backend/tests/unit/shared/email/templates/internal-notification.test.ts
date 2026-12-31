import { renderInternalNotification } from '@shared/email/templates/internal-notification';

describe('renderInternalNotification', () => {
  it('escapes every value typed by the sender, preview included', () => {
    const typed = '<img src=x>';
    const html = renderInternalNotification(
      { name: typed, email: typed, message: `${typed}\nline`, userAgent: typed },
      {
        heading: 'Heading',
        intro: 'Intro',
        preheader: `${typed} preview`,
        footerNote: 'Footer',
        leadingFields: [['Museum', typed]],
      },
    );

    expect(html).not.toContain(typed);
    expect(html).toContain('&lt;img src=x&gt; preview');
    expect(html).toContain('&lt;img src=x&gt;<br/>line');
    expect(html.indexOf('Museum')).toBeLessThan(html.indexOf('Name'));
  });
});
