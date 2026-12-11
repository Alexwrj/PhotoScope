// @vitest-environment jsdom

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onlineManager } from '@tanstack/query-core';
import { AxiosError } from 'axios';
import { expect, test } from 'vitest';
import { cardCollectionQueryKey } from '@/entities/card';
import { DownloadPanel } from '../index';
import { createDownloadHarness, sampleCard } from '../test/createDownloadHarness';
import styles from './DownloadPanel.module.scss';

test('mounts in the idle state without activating the controller', ({ onTestFinished }) => {
  const { viewModel, queryClient, requests, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  render(<DownloadPanel viewModel={viewModel} />);

  expect(screen.getByRole('status')).toHaveTextContent('Preparing collection…');
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(requests).toHaveLength(0);
  expect(queryClient.getQueryState(cardCollectionQueryKey)).toBeUndefined();
});

test('renders real progress without announcing byte ticks and waits for success after 100%', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requestAt, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  controller.subscribe();
  const load = controller.load();
  const request = requestAt(0);
  render(<DownloadPanel viewModel={viewModel} />);

  const status = screen.getByRole('status');
  const progress = screen.getByRole('progressbar', { name: 'Collection download progress' });
  const determinateClass = styles.determinate;
  if (!determinateClass) throw new Error('Determinate progress styles are missing.');
  act(() => request.progress(128));
  expect(progress).not.toHaveAttribute('aria-valuenow');
  expect(progress).not.toHaveClass(determinateClass);
  expect(screen.getByText('128 B')).toBeInTheDocument();
  expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();

  act(() => request.progress(66_048, 131_072));
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  expect(screen.getByRole('progressbar')).toHaveClass(determinateClass);
  expect(screen.getByText('50%')).toBeInTheDocument();
  expect(screen.getByText('64.5 KiB / 128 KiB')).toBeInTheDocument();
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('Downloading collection…');
  expect(within(status).queryByText('50%')).not.toBeInTheDocument();

  act(() => request.progress(131_072, 131_072));
  expect(status).toHaveTextContent('Finishing download…');
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();

  await act(async () => {
    request.respond([sampleCard]);
    await load;
  });
  expect(status).toHaveTextContent('1 card loaded.');
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

test('cancels the active download using the keyboard', async ({ onTestFinished }) => {
  const { controller, viewModel, requestAt, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  const user = userEvent.setup();
  controller.subscribe();
  const load = controller.load();
  const request = requestAt(0);
  render(<DownloadPanel viewModel={viewModel} />);

  await user.tab();
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  await user.keyboard('{Enter}');
  await load;
  expect(request.signal?.aborted).toBe(true);
  expect(screen.getByRole('status')).toHaveTextContent('Download cancelled.');
  expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(reportedErrors).toHaveLength(0);
});

test('can cancel while waiting for connection and retry when online', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requests, requestAt, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  const user = userEvent.setup();
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  onTestFinished(() => onlineManager.setOnline(wasOnline));
  controller.subscribe();
  const load = controller.load();
  render(<DownloadPanel viewModel={viewModel} />);

  expect(screen.getByRole('status')).toHaveTextContent('Waiting for connection…');
  expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
  expect(screen.getByText('0 B')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await load;
  expect(requests).toHaveLength(0);
  expect(screen.getByRole('status')).toHaveTextContent('Download cancelled.');

  onlineManager.setOnline(true);
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  await act(async () => requestAt(0).respond([]));
  expect(screen.getByRole('status')).toHaveTextContent('0 cards loaded.');
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
});

test('shows a safe message after a failure and can retry the failed request', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requestAt, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  const user = userEvent.setup();
  controller.subscribe();
  const load = controller.load();
  render(<DownloadPanel viewModel={viewModel} />);
  const privateDetails = 'Internal service error with transport details';
  await act(async () => {
    requestAt(0).reject(new AxiosError(privateDetails));
    await load;
  });

  expect(screen.getByRole('status')).toHaveTextContent('Couldn’t load the collection. Try again.');
  expect(screen.queryByText(privateDetails)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('status')).toHaveTextContent('Downloading collection…');
  await act(async () => requestAt(1).respond([sampleCard]));
  expect(screen.getByRole('status')).toHaveTextContent('1 card loaded.');
  expect(reportedErrors).toHaveLength(0);
});

test('a retry click reaches the injected reporter for an unexpected rejection', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requestAt, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  const user = userEvent.setup();
  controller.subscribe();
  const load = controller.load();
  requestAt(0).reject(new AxiosError('First request failed'));
  await load;
  render(<DownloadPanel viewModel={viewModel} />);

  await user.click(screen.getByRole('button', { name: 'Retry' }));
  const error = new TypeError('Unexpected adapter failure');
  await act(async () => requestAt(1).reject(error));
  expect(reportedErrors).toHaveLength(1);
  expect(reportedErrors[0]).toBe(error);
  expect(screen.getByRole('status')).toHaveTextContent('Couldn’t load the collection. Try again.');
  expect(screen.queryByText(error.message)).not.toBeInTheDocument();
});
