import { Plus, X } from 'lucide-react';
import OptionsInput from '../../components/OptionsInput';
import Button from '../../components/ui/Button';
import Checkbox from '../../components/ui/Checkbox';
import Field from '../../components/ui/Field';
import IconButton from '../../components/ui/IconButton';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';

const FIELD_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'select', label: 'Dropdown' },
];

/**
 * The template's Form design (which field becomes the title) and its Fields editor. Each field row:
 * label, key, type, required, remove; a Dropdown adds its options below.
 * `editorKey` names the open template, so the options inputs reset when another one opens.
 */
export default function TemplateFields({ schema, editorKey, onSchemaChange, onAdd, onUpdate, onRemove }) {
  const fields = schema.fields || [];
  return (
    <>
      <h3 className="templates-section-title">Form design</h3>
      <p className="templates-muted">Choose which field becomes the object title and define the form fields.</p>
      <details className="templates-example">
        <summary>Example: what each property does</summary>
        <dl className="templates-example-list">
          <dt>Label</dt>
          <dd>Text shown on the form (e.g. &quot;Meeting title&quot;, &quot;Notes&quot;).</dd>
          <dt>Key</dt>
          <dd>Internal name (e.g. <code>title</code>, <code>content</code>). Use <code>content</code> or <code>body</code> for the main text area. Lowercase, no spaces.</dd>
          <dt>Type</dt>
          <dd><strong>Text</strong> = single line. <strong>Long text</strong> = paragraph. <strong>Dropdown</strong> = select one option.</dd>
          <dt>Required</dt>
          <dd>If checked, the form won’t submit until this field has a value.</dd>
          <dt>Options</dt>
          <dd>Only for Dropdown: comma-separated choices (e.g. Draft, In review, Done).</dd>
          <dt>Title field</dt>
          <dd>Which field becomes the knowledge object’s title when you create an object from this template.</dd>
        </dl>
      </details>
      <Field label="Title field">
        {(f) => (
          <Select id={f.id} value={schema.titleField} onChange={(e) => onSchemaChange((s) => ({ ...s, titleField: e.target.value }))}>
            {fields.map((fld) => <option key={fld.key} value={fld.key}>{fld.label || fld.key}</option>)}
            {fields.length === 0 && <option value="title">title</option>}
          </Select>
        )}
      </Field>

      <div className="templates-fields-head">
        <h3 className="templates-section-title" id="templates-fields-title">Fields</h3>
        <Button size="sm" onClick={onAdd}><Plus size={16} aria-hidden="true" />Add field</Button>
      </div>
      {fields.length === 0 ? (
        <p className="templates-muted">No fields. Add one to define the form.</p>
      ) : (
        <div>
          <div className="templates-field templates-fields-columns" aria-hidden="true" data-testid="templates-fields-columns">
            <span>Label</span>
            <span>Key</span>
            <span>Type</span>
            <span>Required</span>
          </div>
          <ul className="templates-fields" aria-labelledby="templates-fields-title">
            {fields.map((fld, i) => {
              const n = i + 1;
              return (
                <li key={i} className="templates-field">
                  <Input placeholder="Label, e.g. Title" value={fld.label} onChange={(e) => onUpdate(i, { label: e.target.value })} aria-label={`Label for field ${n}`} />
                  <Input className="templates-key" placeholder="Key, e.g. title" value={fld.key} onChange={(e) => onUpdate(i, { key: e.target.value })} aria-label={`Key for field ${n}`} />
                  <Select value={fld.type} onChange={(e) => onUpdate(i, { type: e.target.value })} aria-label={`Type for field ${n}`}>
                    {FIELD_TYPES.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </Select>
                  <Checkbox label={`Required for field ${n}`} labelHidden checked={!!fld.required} onChange={(on) => onUpdate(i, { required: on })} />
                  <IconButton label={`Remove field ${n}`} icon={X} iconSize={16} onClick={() => onRemove(i)} />
                  {fld.type === 'select' && (
                    <OptionsInput
                      key={`${editorKey}:${i}:${fld.key}`}
                      options={fld.options}
                      onCommit={(opts) => onUpdate(i, { options: opts })}
                      className="ui-input templates-options"
                      placeholder="Options, e.g. Draft, In review, Done"
                      ariaLabel={`Options for field ${n}`}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
