import { useState } from 'react';
import { OBJECT_TYPES } from '../../constants';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import Field from '../../components/ui/Field';
import Input, { Textarea } from '../../components/ui/Input';

/** The prompt editor's fields: name, description, categories (tags), object types, prompt text. */
export default function PromptForm({ form, setForm, error }) {
  const [tagInput, setTagInput] = useState('');
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  function addTag() {
    const tag = tagInput.trim();
    if (!tag || form.tags.includes(tag)) return;
    setForm((f) => ({ ...f, tags: [...f.tags, tag].sort() }));
    setTagInput('');
  }

  const removeTag = (tag) => setForm((f) => ({ ...f, tags: f.tags.filter((t) => t !== tag) }));

  const toggleAppliesTo = (type) => setForm((f) => ({
    ...f,
    applies_to_types: f.applies_to_types.includes(type)
      ? f.applies_to_types.filter((x) => x !== type)
      : [...f.applies_to_types, type],
  }));

  return (
    <div className="prompts-editor">
      {error && <div className="ui-page-error" role="alert">{error}</div>}
      <Field label="Name">
        {(f) => <Input id={f.id} type="text" {...field('name')} placeholder="e.g. Executive summary" required />}
      </Field>
      <Field label="Description (optional)">
        {(f) => <Input id={f.id} type="text" {...field('description')} placeholder="When you use this prompt" />}
      </Field>
      <div>
        <div className="prompts-chips">
          {(form.tags || []).map((tag) => (
            <Chip key={tag} onRemove={() => removeTag(tag)} removeLabel={`Remove category ${tag}`}>{tag}</Chip>
          ))}
        </div>
        <Field label="Categories">
          {(f) => (
            <div className="prompts-tag-row">
              <Input
                id={f.id}
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                placeholder="Add a category (e.g. summarization, writing)"
              />
              <Button onClick={addTag} disabled={!tagInput.trim()}>Add</Button>
            </div>
          )}
        </Field>
      </div>
      <fieldset className="prompts-types">
        <legend>Use on object types (empty = any)</legend>
        {OBJECT_TYPES.map((type) => (
          <label key={type}>
            <input type="checkbox" checked={form.applies_to_types.includes(type)} onChange={() => toggleAppliesTo(type)} />
            {type}
          </label>
        ))}
      </fieldset>
      <Field label="Prompt text">
        {(f) => (
          <Textarea
            id={f.id}
            {...field('prompt_text')}
            placeholder="Paste or write the prompt. When run on an object, the app will send the object title and content with this prompt to AI (if enabled)."
            rows={8}
          />
        )}
      </Field>
    </div>
  );
}
