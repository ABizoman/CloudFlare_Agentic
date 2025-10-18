interface ShortlistTableProps {
  shortlist?: Array<{
    id: string;
    name: string;
    status: string;
  }>;
}

const emptyState = [
  {
    id: "placeholder-1",
    name: "Example Performer",
    status: "invited",
  },
];

export function ShortlistTable({
  shortlist = emptyState,
}: ShortlistTableProps) {
  return (
    <section>
      <h2>Shortlist</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {shortlist.map((item) => (
            <tr key={item.id}>
              <td>{item.name}</td>
              <td>{item.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
