import { createClient } from '@aws-amplifygen3/backend-client-js'

const url = import.meta.env.AMPLIFY_BACKEND_URL
const key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY

// null when the app was built without a backend: the site must still work then.
export const backend = url && key ? createClient(url, key) : null
