/**
 * An example Skill for the course's shop: the procedure for a return, which
 * uses the same tools as the shipping assistant.
 */

export const SKILL_FOLDER = 'devoluciones'

export const SKILL_FRONTMATTER = `---
name: devoluciones
description: Gestiona la devolución de un pedido de la tienda. Úsala cuando un cliente quiera devolver un pedido, pregunte si todavía puede hacerlo o cuánto le costará enviarlo de vuelta.
---`

export const SKILL_BODY = `# Devoluciones

1. Busca el pedido con buscar_ultimo_pedido. Si el cliente no te ha dado su número de cliente, pídeselo.
2. Comprueba el plazo: se admiten devoluciones hasta 30 días después de la entrega. Fuera de plazo, explícalo y no sigas.
3. Cotiza la recogida con cotizar_envio: la ciudad del cliente es el origen y el almacén del pedido, el destino.
4. Si el cliente está en Baleares, Canarias, Ceuta o Melilla, lee reglas/islas-y-ciudades-autonomas.md antes de responder.
5. Para la etiqueta, ejecuta scripts/etiqueta_devolucion.py con el id del pedido y da al cliente el enlace que devuelve.

Responde con los días de plazo que quedan, el coste de la recogida y los pasos siguientes, en ese orden.`

/** Files in the Skill's folder besides SKILL.md, loaded only when the body tells the agent to. */
export const SKILL_FILES = ['reglas/islas-y-ciudades-autonomas.md', 'scripts/etiqueta_devolucion.py']
