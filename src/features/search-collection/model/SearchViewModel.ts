import { action, computed, makeObservable, observable } from 'mobx';
import type { CardCollectionController } from '@/entities/card';

const SEARCH_DEBOUNCE_MS = 300;

export class SearchViewModel {
  private inputValue: string;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly controller: CardCollectionController) {
    this.inputValue = controller.appliedQuery;

    makeObservable<this, 'inputValue'>(this, {
      inputValue: observable,
      canClear: computed,
      setValue: action,
      dispose: action,
    });
  }

  get value(): string {
    return this.inputValue;
  }

  get canClear(): boolean {
    return this.inputValue.length > 0;
  }

  setValue(value: string): void {
    this.cancelDebounce();
    this.inputValue = value;

    if (value === '') {
      this.controller.applyQuery('');
      return;
    }

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = undefined;
      this.controller.applyQuery(value);
    }, SEARCH_DEBOUNCE_MS);
  }

  readonly clear = (): void => {
    this.setValue('');
  };

  dispose(): void {
    this.cancelDebounce();
    this.inputValue = this.controller.appliedQuery;
  }

  private cancelDebounce(): void {
    clearTimeout(this.debounceTimer);
    this.debounceTimer = undefined;
  }
}
