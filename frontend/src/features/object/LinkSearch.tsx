import Combobox from '../../components/ui/Combobox';
import { formatObjectTypeLabel } from '../../constants';
import type { useLinks } from './hooks/useLinks';
import type { OutgoingLink } from './types';

type Props = {
  links: Pick<ReturnType<typeof useLinks>, 'addLink' | 'search'>;
  outgoingLinks: OutgoingLink[];
};

/**
 * "+ Link to…" (board 03): a combobox over the server's search of the user's own objects.
 * Objects already linked out are left out; picking one links it.
 */
export default function LinkSearch({ links, outgoingLinks }: Props) {
  const { addLink, search } = links;
  const options = search.results
    .filter((o) => !outgoingLinks.some((l) => l.to_object_id === o.id))
    .map((o) => ({ value: o.id, label: o.title, hint: formatObjectTypeLabel(o.type) }));
  return (
    <Combobox
      label="Search objects to link"
      labelHidden
      placeholder="+ Link to…"
      options={options}
      filter={false}
      onQueryChange={search.setQuery}
      emptyText={search.query.trim() ? 'No objects found' : 'Type to search'}
      onSelect={(id) => { addLink(id); }}
    />
  );
}
