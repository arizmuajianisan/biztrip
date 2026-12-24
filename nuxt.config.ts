// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    'nuxt-auth-utils',
    'nitro-cloudflare-dev'
  ],

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    dbUrl: '',
    seedToken: '',
    // Lets anyone create an account through Google. Set with NUXT_OPEN_SIGNUP.
    openSignup: false,
    oauth: {
      google: {
        clientId: '',
        clientSecret: ''
      }
    },
    public: {
      homeCurrency: 'JPY'
    }
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    preset: 'cloudflare_module'
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  }
})
