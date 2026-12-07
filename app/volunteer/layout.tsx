export default function VolunteerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen-dvh min-w-0 min-[1100px]:bg-[#f3f4f1]">
      {children}
    </div>
  );
}
