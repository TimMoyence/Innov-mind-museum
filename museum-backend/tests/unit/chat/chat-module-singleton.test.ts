import { ChatModule, getActiveChatModule, setActiveChatModule } from '@modules/chat/chat-module';

describe('chat module registry', () => {
  afterEach(() => {
    setActiveChatModule(new ChatModule());
  });

  it('exposes a default ChatModule instance on import', () => {
    expect(getActiveChatModule()).toBeInstanceOf(ChatModule);
  });

  it('replaces the active module via setActiveChatModule()', () => {
    const swap = new ChatModule();
    setActiveChatModule(swap);
    expect(getActiveChatModule()).toBe(swap);
  });
});
