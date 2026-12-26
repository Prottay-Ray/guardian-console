import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { editorApi, type ImportRequest, type OpenSessionRequest } from '@/api/endpoints';
import { refreshServices } from '@/features/services';

/** Reads a file into an editing session and goes to the builder, where people see it before they save. */
export function useImportFlow() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (request: ImportRequest) => editorApi.import(request),
    // A file can be large, and nobody asks for it again.
    gcTime: 0,
    // The services of the project may have changed, and the next choice has to be among the current ones.
    onError: () => refreshServices(queryClient),
    onSuccess: ({ id }) => navigate({ to: '/editor/$sessionId', params: { sessionId: id } }),
  });
}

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
