interface ThreadViewProps {
  messages?: Array<{
    id: string;
    author: "talent" | "planner" | "system";
    body: string;
  }>;
}

const defaultMessages = [
  {
    id: "placeholder-msg",
    author: "system" as const,
    body: "Conversation with talent will appear here.",
  },
];

export function ThreadView({ messages = defaultMessages }: ThreadViewProps) {
  return (
    <section>
      <h2>Thread</h2>
      <ul>
        {messages.map((message) => (
          <li key={message.id}>
            <strong>{message.author}:</strong> {message.body}
          </li>
        ))}
      </ul>
    </section>
  );
}
