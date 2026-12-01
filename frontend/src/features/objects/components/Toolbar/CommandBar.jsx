import { Search } from 'lucide-react';
import Input from '../../../../components/ui/Input';
import './CommandBar.css';

/** The All objects search field (header action). Results update as you type; Enter applies at once. */
export default function CommandBar({ searchInputRef, searchQuery, onSearchChange, onSearchSubmit }) {
  return (
    <form className="command-bar" role="search" onSubmit={onSearchSubmit}>
      <Search size={16} aria-hidden="true" className="command-bar-icon" />
      <Input
        ref={searchInputRef}
        type="search"
        className="command-bar-input"
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder="Search knowledge objects…"
        aria-label="Search knowledge objects"
      />
    </form>
  );
}
