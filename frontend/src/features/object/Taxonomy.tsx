import QueryError from '../../components/QueryError';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import Combobox from '../../components/ui/Combobox';
import type { useTaxonomyActions } from './hooks/useTaxonomyActions';
import type { PanelName } from './useObjectPage';
import type { Named, SuggestedTag } from './types';

type Props = {
  isOwner: boolean;
  objectDomains: Named[];
  objectTags: Named[];
  availableDomains: Named[];
  availableTags: Named[];
  suggestedTags: SuggestedTag[];
  panelErrors: Partial<Record<PanelName, unknown>>;
  retryPanel: (name: PanelName) => unknown;
  actions: Pick<ReturnType<typeof useTaxonomyActions>, 'addDomain' | 'removeDomain' | 'addTag' | 'removeTag'>;
};

/**
 * The Domain and Tags rows of the Properties grid (`dt`/`dd` pairs, so it sits inside a `dl`): chips,
 * then a tag input. Tags also offer the suggested tags as AI chips with Add. Only the owner adds or
 * removes. The pickers stay mounted when nothing is left to add, so focus isn't dropped.
 */
export default function Taxonomy({ isOwner, objectDomains, objectTags, availableDomains, availableTags, suggestedTags, panelErrors, retryPanel, actions }: Props) {
  const { addDomain, removeDomain, addTag, removeTag } = actions;
  const domainsError = panelErrors.domains ?? panelErrors.taxonomy;
  const tagsError = panelErrors.tags ?? panelErrors.taxonomy;
  const suggestions = suggestedTags.filter((s) => !objectTags.some((ot) => ot.id === s.tag_id));
  return (
    <>
      <div className="object-prop">
        <dt>Domain</dt>
        <dd>
          {domainsError ? (
            <QueryError what="domains" error={domainsError} onRetry={() => retryPanel(panelErrors.domains ? 'domains' : 'taxonomy')} />
          ) : (
            <div className="object-tag-input">
              {objectDomains.length === 0 && !isOwner && <span className="detail-empty">None</span>}
              {objectDomains.map((d) => (
                <Chip key={d.id} onRemove={isOwner ? () => removeDomain(d.id) : undefined} removeLabel={`Remove domain ${d.name}`}>{d.name}</Chip>
              ))}
              {isOwner && (
                <Combobox
                  label="Add domain"
                  labelHidden
                  placeholder="Add domain…"
                  emptyText={availableDomains.length === 0 ? 'No more domains to add' : undefined}
                  options={availableDomains.map((d) => ({ value: d.id, label: d.name }))}
                  onSelect={addDomain}
                />
              )}
            </div>
          )}
        </dd>
      </div>
      <div className="object-prop">
        <dt>Tags</dt>
        <dd>
          {tagsError ? (
            <QueryError what="tags" error={tagsError} onRetry={() => retryPanel(panelErrors.tags ? 'tags' : 'taxonomy')} />
          ) : (
            <>
              <div className="object-tag-input">
                {objectTags.length === 0 && !isOwner && <span className="detail-empty">None</span>}
                {objectTags.map((t) => (
                  <Chip key={t.id} onRemove={isOwner ? () => removeTag(t.id) : undefined} removeLabel={`Remove tag ${t.name}`}>{t.name}</Chip>
                ))}
                {isOwner && (
                  <Combobox
                    label="Add tag"
                    labelHidden
                    placeholder="Add tag…"
                    emptyText={availableTags.length === 0 ? 'No more tags to add' : undefined}
                    options={availableTags.map((t) => ({ value: t.id, label: t.name }))}
                    onSelect={addTag}
                  />
                )}
              </div>
              {isOwner && suggestions.length > 0 && (
                <ul className="object-tag-suggestions" aria-label="Suggested tags">
                  {suggestions.map((s) => (
                    <li key={s.tag_id} title={`Used ${s.usage_count}× in related objects`}>
                      <Chip tone="ai">{s.tag_name}</Chip>
                      <Button size="sm" variant="ghost" aria-label={`Add tag ${s.tag_name}`} onClick={() => addTag(s.tag_id)}>Add</Button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </dd>
      </div>
    </>
  );
}
