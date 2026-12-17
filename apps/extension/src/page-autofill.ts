import type { FieldDescriptor } from './autofill-matcher.js';

// Keep every helper inside its exported function: Chrome serializes executeScript.func.
export function scanPageFields(): { url: string; fields: FieldDescriptor[] } {
  const fields: FieldDescriptor[] = [];
  const labelText = (node: Element | null): string => {
    if (!node || node.matches('input, select, textarea, script, style')) return '';
    const clone = node.cloneNode(true) as Element;
    clone
      .querySelectorAll('input, select, textarea, script, style')
      .forEach((child) => child.remove());
    return clone.textContent ?? '';
  };
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('input, select, textarea');
  controls.forEach((element, index) => {
    const type = element instanceof HTMLInputElement ? element.type.toLowerCase() : '';
    const autocomplete = element.getAttribute('autocomplete') ?? '';
    if (
      element.matches(':disabled') ||
      ('readOnly' in element && element.readOnly) ||
      (element instanceof HTMLInputElement &&
        !['text', 'email', 'tel', 'url', 'search', 'password'].includes(type)) ||
      /\b(?:new-password|one-time-code|cc-[\w-]+)\b/iu.test(autocomplete)
    ) {
      return;
    }
    if (
      element.getClientRects().length === 0 ||
      element.closest('[hidden], [inert], [aria-hidden="true"]')
    ) {
      return;
    }
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse' ||
        style.opacity === '0' ||
        style.contentVisibility === 'hidden'
      ) {
        return;
      }
    }
    const label = [
      ...(element.labels ?? []),
      ...(element.getAttribute('aria-labelledby') ?? '')
        .split(/\s+/u)
        .filter(Boolean)
        .map((id) => document.getElementById(id)),
    ]
      .map(labelText)
      .concat(element.getAttribute('aria-label') ?? '')
      .join(' ')
      .replace(/\s+/gu, ' ')
      .trim();
    fields.push({
      index,
      tag: element.tagName.toLowerCase(),
      type,
      name: element.getAttribute('name') ?? '',
      id: element.id,
      autocomplete,
      placeholder: element.getAttribute('placeholder') ?? '',
      label,
    });
  });
  return { url: location.href, fields };
}

export function fillPageFields(
  expectedUrl: string,
  fills: { field: FieldDescriptor; value: string }[],
): { filled: number; error?: string } {
  const urlMatches = (): boolean => {
    if (location.href !== expectedUrl || !/^https?:\/\//iu.test(expectedUrl)) return false;
    try {
      const url = new URL(expectedUrl);
      return !url.username && !url.password && !expectedUrl.split('/')[2]?.includes('@');
    } catch {
      return false;
    }
  };
  if (!urlMatches()) return { filled: 0, error: 'The page URL changed. Scan the page again.' };
  const controls = document.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('input, select, textarea');
  const labelText = (node: Element | null): string => {
    if (!node || node.matches('input, select, textarea, script, style')) return '';
    const clone = node.cloneNode(true) as Element;
    clone
      .querySelectorAll('input, select, textarea, script, style')
      .forEach((child) => child.remove());
    return clone.textContent ?? '';
  };
  const describe = (
    element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
    index: number,
  ): FieldDescriptor | null => {
    const type = element instanceof HTMLInputElement ? element.type.toLowerCase() : '';
    const autocomplete = element.getAttribute('autocomplete') ?? '';
    if (
      element.matches(':disabled') ||
      ('readOnly' in element && element.readOnly) ||
      (element instanceof HTMLInputElement &&
        !['text', 'email', 'tel', 'url', 'search', 'password'].includes(type)) ||
      /\b(?:new-password|one-time-code|cc-[\w-]+)\b/iu.test(autocomplete)
    ) {
      return null;
    }
    if (
      element.getClientRects().length === 0 ||
      element.closest('[hidden], [inert], [aria-hidden="true"]')
    ) {
      return null;
    }
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse' ||
        style.opacity === '0' ||
        style.contentVisibility === 'hidden'
      ) {
        return null;
      }
    }
    const label = [
      ...(element.labels ?? []),
      ...(element.getAttribute('aria-labelledby') ?? '')
        .split(/\s+/u)
        .filter(Boolean)
        .map((id) => document.getElementById(id)),
    ]
      .map(labelText)
      .concat(element.getAttribute('aria-label') ?? '')
      .join(' ')
      .replace(/\s+/gu, ' ')
      .trim();
    const hints =
      `${element.getAttribute('name') ?? ''} ${element.id} ${label} ${element.getAttribute('placeholder') ?? ''}`
        .replace(/([A-Z]+)([A-Z][a-z])/gu, '$1 $2')
        .replace(/([a-z\d])([A-Z])/gu, '$1 $2')
        .toLowerCase()
        .replace(/[^a-z\d]+/gu, ' ');
    if (
      /\b(?:otp|totp|captcha|cvv|cvc|pin|2fa|mfa|one time|verification code|security code|auth(?:entication)? code|(?:new|confirm|repeat|retype) password|password (?:confirm|confirmation|again|repeat))\b/u.test(
        hints,
      )
    ) {
      return null;
    }
    return {
      index,
      tag: element.tagName.toLowerCase(),
      type,
      name: element.getAttribute('name') ?? '',
      id: element.id,
      autocomplete,
      placeholder: element.getAttribute('placeholder') ?? '',
      label,
    };
  };
  const fingerprintMatches = (actual: FieldDescriptor | null, expected: FieldDescriptor): boolean =>
    actual !== null &&
    !expected.hidden &&
    !expected.disabled &&
    !expected.readOnly &&
    actual.index === expected.index &&
    actual.tag === expected.tag &&
    actual.type === expected.type &&
    actual.name === expected.name &&
    actual.id === expected.id &&
    actual.autocomplete === expected.autocomplete &&
    actual.placeholder === expected.placeholder &&
    actual.label === expected.label;

  const prepared: {
    element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    field: FieldDescriptor;
    value: string;
    setter: (this: Element, value: string) => void;
  }[] = [];
  const seen = new Set<number>();
  for (const { field, value } of fills) {
    if (
      !Number.isInteger(field.index) ||
      field.index < 0 ||
      seen.has(field.index) ||
      typeof value !== 'string'
    ) {
      return { filled: 0, error: 'The selected fields are invalid. Scan the page again.' };
    }
    seen.add(field.index);
    const element = controls[field.index];
    if (!element || !fingerprintMatches(describe(element, field.index), field)) {
      return { filled: 0, error: 'A selected field changed. Scan the page again.' };
    }
    let nextValue = value;
    const prototype =
      element instanceof HTMLInputElement
        ? HTMLInputElement.prototype
        : element instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLTextAreaElement.prototype;
    if (element instanceof HTMLSelectElement) {
      const comparable = value.trim().toLowerCase();
      const option = Array.from(element.options).find(
        (candidate) =>
          !candidate.disabled &&
          !candidate.closest('optgroup:disabled') &&
          (candidate.value === value || candidate.textContent?.trim().toLowerCase() === comparable),
      );
      if (!option || element.multiple) {
        return { filled: 0, error: 'A selected field cannot accept this value.' };
      }
      nextValue = option.value;
    }
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set as
      ((this: Element, value: string) => void) | undefined;
    if (!setter) return { filled: 0, error: 'A selected field cannot be filled.' };
    prepared.push({ element, field, value: nextValue, setter });
  }

  let filled = 0;
  for (const { element, field, value, setter } of prepared) {
    // Input handlers can navigate or replace later controls after preflight has passed.
    if (
      !urlMatches() ||
      document.querySelectorAll('input, select, textarea')[field.index] !== element ||
      !fingerprintMatches(describe(element, field.index), field)
    ) {
      return { filled, error: 'The page changed during filling. Scan the page again.' };
    }
    setter.call(element, value);
    filled += 1;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return { filled };
}
