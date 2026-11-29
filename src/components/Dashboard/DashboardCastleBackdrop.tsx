import './DashboardCastleBackdrop.css';

interface DashboardCastleBackdropProps {
  active: boolean;
}

/** Motivating backdrop of the completed castle behind the dashboard. */
export function DashboardCastleBackdrop({ active }: DashboardCastleBackdropProps) {
  if (!active) return null;

  const imageUrl = `${import.meta.env.BASE_URL}assets/castle/fortress-complete.jpg`;

  return (
    <div className="dashboard-castle-backdrop" aria-hidden="true">
      <img
        className="dashboard-castle-backdrop__image"
        src={imageUrl}
        alt=""
        decoding="async"
      />
      <div className="dashboard-castle-backdrop__veil" />
    </div>
  );
}
