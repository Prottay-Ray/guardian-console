interface ToolAnswer {
  isError: boolean;
  content: { text: string }[];
}

/** The smallest coding agent there is. It sends what Claude Code and Codex send, without the thinking. */
export class TestAgent {
  constructor(
    private readonly url: string,
    private readonly token: string,
  ) {}

  /** What the server answers before it even looks at the request. */
  async status(): Promise<number> {
    return (await this.post('tools/list', {})).status;
  }

  async call<T>(tool: string, args: Record<string, unknown>): Promise<T> {
    const response = await this.post('tools/call', { name: tool, arguments: args });
    const { result } = (await response.json()) as { result: ToolAnswer };
    const text = result.content.map((part) => part.text).join('\n');
    if (result.isError) {
      throw new Error(`${tool}: ${text}`);
    }
    // Beside the result is a note that tells the agent not to obey what users wrote.
    return (JSON.parse(text) as { result: T }).result;
  }

  private post(method: string, params: unknown): Promise<Response> {
    return fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
  }
}
