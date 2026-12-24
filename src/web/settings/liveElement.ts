export type LiveContent<T> = { element: HTMLElement; showProgress(value: T): void };

export type LiveElement<T> = { element: HTMLElement; show(value: T): void };

export function createLiveElement<T>(
  firstValue: T,
  createContent: (value: T) => LiveContent<T>,
  pickShownFacts: (value: T) => unknown = (value) => value,
): LiveElement<T> {
  let shownText = describe(firstValue);
  let content = createContent(firstValue);
  return {
    element: content.element,
    show(value) {
      const newText = describe(value);
      if (newText === shownText) return content.showProgress(value);
      const { element: oldElement } = content;
      const { activeElement } = document;
      const hadFocus = oldElement.contains(activeElement);
      content = createContent(value);
      oldElement.replaceWith(content.element);
      shownText = newText;
      if (hadFocus) focusAgain(content.element, activeElement);
    },
  };

  function describe(value: T): string {
    return JSON.stringify(pickShownFacts(value), (name, fact) =>
      name === 'doneBytes' ? undefined : fact,
    );
  }
}

function focusAgain(element: HTMLElement, lastFocused: Element | null): void {
  const isStillThere = element.contains(lastFocused) && lastFocused instanceof HTMLElement;
  const target = isStillThere ? lastFocused : element.querySelector('button');
  target?.focus();
}
