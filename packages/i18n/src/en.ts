export const en = {
  'app.name': 'Pehlook',
  'app.tagline': 'Look first, then buy.',
  'app.continue': 'Continue',
  'app.tryAgain': 'Try again',
  'home.title': 'Home',
  'home.empty': 'Nothing here yet',
  'service.checking': 'Checking the service',
  'service.ok': 'Service is working',
  'service.down': "Can't reach the service",
  'errors.INVALID_REQUEST': 'Something in the request is missing or wrong',
  'errors.SIGN_IN_REQUIRED': 'Please sign in',
  'errors.FORBIDDEN': "You can't do that",
  'errors.NOT_FOUND': "We couldn't find that",
  'errors.TOO_MANY_REQUESTS': 'Too many tries. Please wait',
  'errors.SERVER_ERROR': 'Something went wrong. Please try again',
} as const;

export type MessageKey = keyof typeof en;
