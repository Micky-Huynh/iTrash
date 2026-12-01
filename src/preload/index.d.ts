import type { ITrashApi } from './index'

declare global {
  interface Window {
    iTrash: ITrashApi
  }
}

export {}
