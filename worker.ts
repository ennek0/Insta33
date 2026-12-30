import { analyze } from './parse'
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ groups: await analyze(data) })
  } catch (error) {
    self.postMessage({ error: (error as Error).message })
  }
}
