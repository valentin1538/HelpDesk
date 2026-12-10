/**
 * Barres horizontales à une seule teinte (grandeur) : libellé à gauche, valeur au bout de la barre.
 * La valeur est toujours écrite (jamais seulement au survol) ; la liste est lisible par un
 * lecteur d'écran comme une liste « libellé : valeur ».
 *   items : [{ key, label, value, display?, note? }] — `display` : texte affiché (sinon la valeur),
 *           `note` : précision discrète après la valeur (ex. « 39 tickets »)
 *   max   : échelle fixe (ex. 100 pour des pourcentages) ; sinon la plus grande valeur
 */
export default function BarList({ items, label, max: scale }) {
  const max = scale ?? Math.max(...items.map((i) => i.value), 0);
  if (items.length === 0 || max === 0) {
    return <p className="chart-empty">Aucune donnée sur la période.</p>;
  }
  return (
    <ul className="barlist" aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className="barlist-row">
          <span className="barlist-label">{item.label}</span>
          <span className="barlist-track" aria-hidden="true">
            <span
              className="barlist-bar"
              style={{ width: `${Math.max(2, (item.value / max) * 100)}%` }}
            />
          </span>
          <span className="barlist-value">
            {item.display ?? item.value}
            {item.note && <span className="barlist-note"> · {item.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
