import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { editorApi, type OpenSessionRequest } from '@/api/endpoints';

/** Opens an editing session and goes to the builder. */
export function useOpenEditor(
  options: { onError?: (error: Error) => void; ignoreBlocker?: boolean } = {},
) {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (target: OpenSessionRequest) => editorApi.open(target),
    onError: options.onError,
    onSuccess: (session) =>
      navigate({
        to: '/editor/$sessionId',
        params: { sessionId: session.id },
        ignoreBlocker: options.ignoreBlocker,
      }),
  });
}
