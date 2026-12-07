<script lang="ts">
	import SearchBar from "@/components/ui/input/SearchBar.svelte";
	import Button from "@/components/ui/input/Button.svelte";
	import { m } from "@/lib/paraglide/messages";
	import { Network } from "@lucide/svelte";

	let {
		query = $bindable(),
		family = $bindable()
	}: {
		query: string;
		family: boolean;
	} = $props();
</script>

<div class="flex items-center gap-2 mb-2 mt-1">
	<SearchBar placeholder={m.search_placeholder_pokemon()} bind:query />
	<Button
		type="button"
		variant={family ? "secondary" : "outline"}
		class="px-3 shrink-0"
		aria-pressed={family}
		onclick={() => (family = !family)}
	>
		<Network class="size-4" />
		{m.pokemon_picker_family()}
	</Button>
</div>
