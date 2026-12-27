import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach } from 'vitest';
import { createTestI18n } from '../../i18n/testInstance';

export const reviewI18n = await createTestI18n('zh-CN');

beforeEach(async () => { await reviewI18n.changeLanguage('zh-CN'); });

export function renderReview(element: ReactElement) {
  return render(element, {
    wrapper: ({ children }: { children: ReactNode }) => <I18nextProvider i18n={reviewI18n}>{children}</I18nextProvider>,
  });
}
