<!-- publishes the open page as a website, in the sidebar -->
<template>
  <app-loading-spinner v-if="state === 'loading'" />
  <div v-else-if="state === 'failed'" class="flex flex-col items-start gap-2 p-2 text-sm">
    <p class="m-0" role="alert" v-text="$gettext('Failed to check whether it is published')" />
    <oc-button appearance="outline" @click="reload">{{ $gettext('Try again') }}</oc-button>
  </div>
  <div v-else-if="targets[scope]" class="flex flex-col gap-4 p-2 text-sm">
    <fieldset v-if="targets.folder && targets.page" class="m-0 flex flex-col gap-2 border-0 p-0">
      <legend class="mb-2 font-semibold" v-text="$gettext('Content')" />
      <oc-radio
        v-model="scope"
        option="folder"
        :label="$gettext('This page and all subpages')"
        :disabled="!!link"
      />
      <oc-radio
        v-model="scope"
        option="page"
        :label="$gettext('Only this page')"
        :disabled="!!link"
      />
    </fieldset>
    <p
      v-if="scope === 'folder'"
      class="m-0 text-role-on-surface-variant"
      v-text="
        $gettext(
          'Visitors can get every file in this folder, not only its pages. The files of pages include their comments.'
        )
      "
    />
    <p
      v-else-if="hasComments"
      class="m-0 text-role-on-surface-variant"
      v-text="
        $gettext(
          'The website doesn\'t show the comments of this page, but visitors can find them in its file.'
        )
      "
    />

    <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
      <legend class="mb-2 font-semibold" v-text="$gettext('Appearance')" />
      <oc-checkbox
        v-if="scope === 'folder'"
        v-model="showNavigation"
        :label="$gettext('Show navigation')"
      />
      <oc-checkbox v-model="showUpdated" :label="$gettext('Show last update')" />
    </fieldset>

    <template v-if="link">
      <p class="m-0 flex items-center gap-2 font-semibold">
        <oc-icon name="checkbox-circle" fill-type="line" size="small" />
        {{ link.hasPassword ? $gettext('Published with a password') : $gettext('Published') }}
      </p>
      <p v-if="link.type !== 'view'" class="m-0 flex items-start gap-2">
        <oc-icon name="alert" fill-type="line" size="small" />
        {{ $gettext('The link of this website allows more than reading.') }}
      </p>
      <code class="rounded-lg bg-role-surface-container p-2 break-all" v-text="url" />
      <div class="flex flex-wrap gap-2">
        <oc-button type="a" appearance="filled" :href="url" target="_blank">
          {{ $gettext('Open website') }}
        </oc-button>
        <oc-button appearance="outline" @click="copy(url)">
          {{ copied ? $gettext('Copied') : $gettext('Copy link') }}
        </oc-button>
        <oc-button appearance="outline" @click="unpublish">{{ $gettext('Unpublish') }}</oc-button>
      </div>
      <span class="sr-only" role="status" v-text="copied ? $gettext('Copied') : ''" />
    </template>
    <form v-else class="flex flex-col gap-4" autocomplete="off" @submit.prevent="submit">
      <oc-text-input
        v-model="password"
        type="password"
        :label="$gettext('Password')"
        :required-mark="isPasswordEnforced"
        :password-policy="passwordPolicy"
        :generate-password-method="() => passwordPolicyService.generatePassword()"
        :error-message="errorMessage"
        @update:model-value="errorMessage = undefined"
      />
      <oc-button
        class="self-start"
        appearance="filled"
        submit="submit"
        :disabled="!canSubmit"
        :show-spinner="isPublishing"
      >
        {{ $gettext('Publish') }}
      </oc-button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref, Ref, unref } from 'vue'
import { useGettext } from 'vue3-gettext'
import { useClipboard } from '@vueuse/core'
import type { SpaceResource } from '@opencloud-eu/web-client'
import {
  AppLoadingSpinner,
  useLinkTypes,
  useMessages,
  usePasswordPolicyService
} from '@opencloud-eu/web-pkg'
import { usePublishing } from '../composables/usePublishing'

const { $gettext } = useGettext()
const space = inject<Ref<SpaceResource>>('space')
const { showErrorMessage } = useMessages()
const { copy, copied } = useClipboard({ legacy: true })
const {
  targets,
  scope,
  link,
  state,
  reload,
  url,
  showNavigation,
  showUpdated,
  hasComments,
  publish,
  unpublish
} = usePublishing(() => unref(space))

// the rules are the ones of all other links
const passwordPolicyService = usePasswordPolicyService()
const { defaultLinkType, isPasswordEnforcedForLinkType } = useLinkTypes()
const isPasswordEnforced = isPasswordEnforcedForLinkType(unref(defaultLinkType))
const passwordPolicy = passwordPolicyService.getPolicy({ enforcePassword: isPasswordEnforced })
const password = ref('')
const errorMessage = ref<string>()
const isPublishing = ref(false)
const canSubmit = computed(
  () =>
    !unref(isPublishing) &&
    (unref(password) || isPasswordEnforced ? passwordPolicy.check(unref(password)) : true)
)

async function submit() {
  if (!unref(canSubmit)) {
    return
  }
  isPublishing.value = true
  try {
    await publish(unref(password))
    password.value = ''
  } catch (error) {
    console.error(error)
    // e.g. a password that is on the list of banned ones
    const message = error.response?.status === 400 && error.response.data?.error?.message
    if (message) {
      errorMessage.value = $gettext(message)
    } else {
      showErrorMessage({ title: $gettext('Failed to publish website'), errors: [error] })
    }
  } finally {
    isPublishing.value = false
  }
}
</script>
