import { observer } from 'mobx-react-lite';
import { useRef } from 'react';
import type { SearchViewModel } from '../model/SearchViewModel';
import styles from './SearchInput.module.scss';

interface SearchInputProps {
  readonly viewModel: SearchViewModel;
}

export const SearchInput: React.FC<SearchInputProps> = observer(({ viewModel }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.control}>
      <svg className={styles.searchIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="9.5" cy="9.5" r="5.5" />
        <path d="m13.4 13.4 5.6 5.6" />
      </svg>
      <input
        ref={inputRef}
        className={styles.input}
        type="search"
        aria-label="Search cards"
        placeholder="Search cards by name or ID…"
        value={viewModel.value}
        onChange={(event) => viewModel.setValue(event.currentTarget.value)}
      />
      {viewModel.canClear && (
        <button
          className={styles.clear}
          type="button"
          aria-label="Clear search"
          onClick={() => {
            viewModel.clear();
            inputRef.current?.focus();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="m6.4 6.4 11.2 11.2m0-11.2L6.4 17.6" />
          </svg>
        </button>
      )}
    </div>
  );
});
