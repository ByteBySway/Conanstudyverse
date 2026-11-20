export function SideVerticalBadge() {
  return (
    <aside
      aria-label="CBSE Class 10 Exclusivity Badge"
      className="pointer-events-none fixed left-3 top-1/2 z-30 hidden -translate-y-1/2 xl:flex flex-col items-center gap-4 select-none"
    >
      <div className="h-12 w-px bg-gradient-to-b from-transparent via-[#e5c158]/50 to-[#e5c158]/20" />
      <p className="vertical-badge-text text-[10px] font-medium tracking-[0.28em] text-[#e5c158]/80">
        BEST MADE FOR CLASS 10 CBSE STUDENT
      </p>
      <div className="h-12 w-px bg-gradient-to-t from-transparent via-[#e5c158]/50 to-[#e5c158]/20" />
    </aside>
  );
}
