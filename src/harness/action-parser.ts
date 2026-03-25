/**
 * Action Types - TypeScript definitions for QA checklist actions
 *
 * Actions are JSON objects validated by Zod schemas in types.ts.
 * This file provides TypeScript interfaces for use in the step executor.
 */

export type ActionType =
  | 'navigate'
  | 'click'
  | 'hover'
  | 'fill'
  | 'assertTextVisible'
  | 'assertTextNotVisible'
  | 'assertElementVisible'
  | 'assertElementNotVisible'
  | 'assertUrl'
  | 'assertUrlContains'
  | 'waitForLoadState'
  | 'waitForText'
  | 'waitForTextGone'
  | 'wait'
  | 'screenshot'
  | 'selectOption';

export type ElementRole = 'button' | 'link' | 'textbox' | 'checkbox' | 'text' | 'heading' | 'img' | 'menuitem' | 'option' | 'combobox';

export type LoadState = 'load' | 'domcontentloaded' | 'networkidle';

export interface NavigateAction {
  type: 'navigate';
  path: string;
}

export interface ClickAction {
  type: 'click';
  selector:
    | { kind: 'role'; role: ElementRole; name: string }
    | { kind: 'text'; text: string }
    | { kind: 'testid'; testId: string };
}

export interface HoverAction {
  type: 'hover';
  selector:
    | { kind: 'role'; role: ElementRole; name: string }
    | { kind: 'text'; text: string }
    | { kind: 'testid'; testId: string };
}

export interface FillAction {
  type: 'fill';
  label: string;
  value: string;
}

export interface AssertTextVisibleAction {
  type: 'assertTextVisible';
  text: string;
}

export interface AssertTextNotVisibleAction {
  type: 'assertTextNotVisible';
  text: string;
}

export interface AssertElementVisibleAction {
  type: 'assertElementVisible';
  role: ElementRole;
  name: string;
}

export interface AssertElementNotVisibleAction {
  type: 'assertElementNotVisible';
  role: ElementRole;
  name: string;
}

export interface AssertUrlAction {
  type: 'assertUrl';
  path: string;
}

export interface AssertUrlContainsAction {
  type: 'assertUrlContains';
  substring: string;
}

export interface WaitForLoadStateAction {
  type: 'waitForLoadState';
  state: LoadState;
}

export interface WaitForTextAction {
  type: 'waitForText';
  text: string;
}

export interface WaitForTextGoneAction {
  type: 'waitForTextGone';
  text: string;
}

export interface WaitAction {
  type: 'wait';
  ms: number;
}

export interface ScreenshotAction {
  type: 'screenshot';
  name: string;
}

/**
 * SelectOption action - handles dropdown/select interactions
 *
 * Clicks the trigger first, then clicks the option in the popup.
 */
export interface SelectOptionAction {
  type: 'selectOption';
  triggerText?: string;
  triggerTestId?: string;
  optionText: string;
}

export type Action =
  | NavigateAction
  | ClickAction
  | HoverAction
  | FillAction
  | AssertTextVisibleAction
  | AssertTextNotVisibleAction
  | AssertElementVisibleAction
  | AssertElementNotVisibleAction
  | AssertUrlAction
  | AssertUrlContainsAction
  | WaitForLoadStateAction
  | WaitForTextAction
  | WaitForTextGoneAction
  | WaitAction
  | ScreenshotAction
  | SelectOptionAction;
