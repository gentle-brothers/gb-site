import { useMutation, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/features/auth/hooks'
import { postsQueryKey } from '@/features/posts/hooks'
import { deleteAvatar, putToStorage, requestAvatarUpload, saveAvatar } from './api'
import type { CroppedAvatar } from './crop'

/** 사진이 바뀌면 내 정보와 사진이 들어 있는 글 화면을 다시 불러온다. */
function useRefreshAfterChange() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: meQueryKey })
    void queryClient.invalidateQueries({ queryKey: postsQueryKey })
  }
}

export function useUploadAvatar() {
  const refresh = useRefreshAfterChange()
  return useMutation({
    mutationFn: async (photo: CroppedAvatar) => {
      const tickets = await requestAvatarUpload({
        contentType: photo.contentType,
        smallSize: photo.small.size,
        largeSize: photo.large.size,
      })
      await Promise.all([putToStorage(tickets.small, photo.small), putToStorage(tickets.large, photo.large)])
      return saveAvatar({ smallKey: tickets.small.key, largeKey: tickets.large.key })
    },
    onSuccess: refresh,
  })
}

export function useRemoveAvatar() {
  const refresh = useRefreshAfterChange()
  return useMutation({ mutationFn: deleteAvatar, onSuccess: refresh })
}
