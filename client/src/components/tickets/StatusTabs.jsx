/**
 * Onglets de statut au-dessus d'une liste de tickets, avec le nombre de tickets de chaque onglet.
 *   tabs   : [{ key, label }]
 *   counts : { [key]: nombre } (absent pendant le premier chargement)
 */
export default function StatusTabs({ tabs, value, counts = {}, onChange }) {
  return (
    <div className="list-tabs" role="group" aria-label="Filtrer par statut">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className="list-tab"
          aria-pressed={tab.key === value}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
          {counts[tab.key] !== undefined && (
            <span className="list-tab-count">{counts[tab.key]}</span>
          )}
        </button>
      ))}
    </div>
  );
}
