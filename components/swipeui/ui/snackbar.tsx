// swipeui:snackbar@2.0.2
import { Toast, useToast } from '@/components/swipeui/ui/toast';
import type { ToastMessage, ToastProps } from '@/components/swipeui/ui/toast';
/** One application action; shares ToastProvider and its single host. */
export type SnackbarMessage = ToastMessage & { action: NonNullable<ToastMessage['action']> };
export type SnackbarProps = ToastProps & { action: NonNullable<ToastMessage['action']> };
/** Persistent by default so the action remains available. */
export function Snackbar(props: SnackbarProps) {
  return <Toast icon={null} showDismiss={false} {...props} />;
}
/** Enqueue snackbars alongside toasts, without a second provider or overlay host. */
export function useSnackbar() {
  const toast = useToast();
  return {
    ...toast,
    show: (message: SnackbarMessage) => toast.show({ icon: null, showDismiss: false, ...message }),
  };
}
