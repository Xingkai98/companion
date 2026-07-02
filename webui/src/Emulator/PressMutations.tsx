import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { ControlLocation } from '@companion-app/shared/Model/Common.js'
import { trpc, useMutationExt } from '~/Resources/TRPC'
import { dsanMastercueKeymap, keyboardKeymap, logitecKeymap } from './Keymaps.js'

type ButtonPressFn = (location: ControlLocation, pressed: boolean) => void

/** Minimum interval (ms) between successive press/release mutations to the
 *  same button.  iOS Safari can fire both pointer and touch events for a
 *  single tap, causing duplicate press/release cycles.  See #3398. */
const MIN_PRESS_INTERVAL_MS = 80

export function useButtonPressHandler(emulatorId: string): ButtonPressFn {
	const pressedMutation = useMutationExt(trpc.surfaces.emulatorPressed.mutationOptions())

	// Per-button timestamp tracking to debounce rapid duplicate events
	const lastPressRef = useRef<Map<string, number>>(new Map())

	return useCallback(
		(location: ControlLocation, pressed: boolean) => {
			if (!emulatorId) return

			const key = `${location.column}/${location.row}`
			const now = Date.now()
			const last = lastPressRef.current.get(key) ?? 0

			// Drop duplicate events arriving within the debounce window
			if (now - last < MIN_PRESS_INTERVAL_MS) return
			lastPressRef.current.set(key, now)

			if (pressed) {
				console.log('emulator:press', emulatorId, location)
				pressedMutation.mutate({
					id: emulatorId,
					column: location.column,
					row: location.row,
					pressed: true,
				})
			} else {
				console.log('emulator:release', emulatorId, location)
				pressedMutation.mutate({
					id: emulatorId,
					column: location.column,
					row: location.row,
					pressed: false,
				})
			}
		},
		[pressedMutation, emulatorId]
	)
}

export function useKeyboardListener(emulatorId: string, enableExtendedKeymap: boolean): void {
	const pressedMutation = useMutationExt(trpc.surfaces.emulatorPressed.mutationOptions())

	const keymap = useMemo(() => {
		if (enableExtendedKeymap) {
			return { ...keyboardKeymap, ...logitecKeymap, ...dsanMastercueKeymap }
		} else {
			return keyboardKeymap
		}
	}, [enableExtendedKeymap])

	// Register key handlers
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (!emulatorId) return

			const xy = keymap[e.code] ?? keymap[e.keyCode]
			if (xy) {
				console.log('emulator:press', emulatorId, xy)
				pressedMutation.mutate({
					id: emulatorId,
					column: xy[0],
					row: xy[1],
					pressed: true,
				})
			}
		}

		const onKeyUp = (e: KeyboardEvent) => {
			if (!emulatorId) return

			const xy = keymap[e.code] ?? keymap[e.keyCode]
			if (xy) {
				console.log('emulator:release', emulatorId, xy)
				pressedMutation.mutate({
					id: emulatorId,
					column: xy[0],
					row: xy[1],
					pressed: false,
				})
			}
		}

		document.addEventListener('keydown', onKeyDown)
		document.addEventListener('keyup', onKeyUp)

		return () => {
			document.removeEventListener('keydown', onKeyDown)
			document.removeEventListener('keyup', onKeyUp)
		}
	}, [pressedMutation, keymap, emulatorId])
}
