interface EventDetailPageProps {
  params: {
    id: string;
  };
}

export default function EventDetailPage({ params }: EventDetailPageProps) {
  const { id } = params;

  return (
    <main>
      <h1>Event {id}</h1>
      <p>TODO: Render shortlist, thread, and roster details.</p>
    </main>
  );
}
