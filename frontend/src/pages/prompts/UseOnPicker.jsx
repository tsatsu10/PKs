import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSearchResults } from '../../data/objects';
import { emptyPayload } from '../../data/payloads';
import { formatObjectTypeLabel } from '../../constants';
import Combobox from '../../components/ui/Combobox';

const SEARCH_DEBOUNCE_MS = 200;

/**
 * "Use on…": pick an object (searched as you type, limited to the prompt's types) and open it with
 * this prompt ready to run (`?runPrompt=`, handled by the object page's useRunPrompt).
 */
export default function UseOnPicker({ template }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);
  const types = useMemo(() => template.applies_to_types ?? [], [template.applies_to_types]);
  const payload = useMemo(() => ({
    ...emptyPayload(),
    search_query: debounced || null,
    type_filter: types.length === 1 ? types[0] : null,
  }), [debounced, types]);
  const resultsQ = useSearchResults(payload, { keepPrevious: true });
  const options = useMemo(() => (resultsQ.data?.pages ?? []).flat()
    .filter((o) => !types.length || types.includes(o.type))
    .map((o) => ({ value: o.id, label: o.title || 'Untitled', hint: formatObjectTypeLabel(o.type) })), [resultsQ.data, types]);
  return (
    <Combobox
      label="Object"
      options={options}
      filter={false}
      onQueryChange={setQuery}
      placeholder="Search objects…"
      emptyText={resultsQ.isPending ? 'Searching…' : 'No matching objects'}
      onSelect={(id) => navigate(`/objects/${id}?runPrompt=${template.id}`)}
    />
  );
}
