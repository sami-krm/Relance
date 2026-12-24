import { useQuery, useQueryClient } from "@tanstack/react-query";

export async function api<T = unknown>(
	chemin: string,
	init?: RequestInit,
): Promise<T> {
	const res = await fetch(`/api${chemin}`, init);
	if (!res.ok) {
		const corps = (await res.json().catch(() => null)) as {
			message?: string;
			champs?: string[];
		} | null;
		throw Object.assign(new Error(corps?.message ?? `Erreur ${res.status}`), {
			champs: corps?.champs ?? [],
		});
	}
	return (res.status === 204 ? undefined : await res.json()) as T;
}

export const json = (method: string, corps: unknown): RequestInit => ({
	method,
	headers: { "content-type": "application/json" },
	body: JSON.stringify(corps),
});

export function useRessource<T>(chemin: string) {
	const qc = useQueryClient();
	const liste = useQuery({
		queryKey: [chemin],
		queryFn: () => api<T[]>(chemin),
	});
	// Supprimer une entreprise retire aussi ses contacts et offres : on recharge tout.
	const rafraichir = () => qc.invalidateQueries();
	return {
		liste,
		creer: (v: unknown) => api(chemin, json("POST", v)).then(rafraichir),
		modifier: (id: string, v: unknown) =>
			api(`${chemin}/${id}`, json("PATCH", v)).then(rafraichir),
		supprimer: (id: string) =>
			api(`${chemin}/${id}`, { method: "DELETE" }).then(rafraichir),
	};
}
