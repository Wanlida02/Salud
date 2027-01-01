# Panel personal

Una pantalla para el iPhone con agua, pasos, sueño, entrenos de la semana, resumen semanal y accesos a tus aplicaciones.

- **Agua**: lee la hoja «Hidratación» y puede apuntar 125 ml (con el botón o tocando el vaso) y deshacerlo.
- **Entrenos**: lee la hoja «Seguimiento entrenamiento». Cuenta los días con alguna sesión completada.
- **Pasos y sueño**: los manda la app Atajos del iPhone a una hoja nueva, «Panel».
- **Planificador, Entreno e historial de agua**: enlaces.

Cuando se publica, está en **https://wanlida02.github.io/Salud/panel/**. El repositorio no contiene claves ni datos personales: la dirección y la clave se guardan solo en tu iPhone.

## 1. Crear el lector de datos (en el ordenador, unos 10 minutos)

1. Entra en <https://script.google.com/create>.
2. Borra lo que haya y pega [`apps-script/Code.gs`](apps-script/Code.gs). Arriba, pon en `ID_AGUA` e `ID_ENTRENO` los identificadores de tus dos hojas: lo que va entre `/d/` y `/edit` en su dirección.
3. Elige la función **configurar**, pulsa **Ejecutar** y acepta los permisos. En el registro aparece la **CLAVE**: cópiala.
4. **Implementar → Nueva implementación → Aplicación web**:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**

   Copia la dirección que termina en `/exec`.

Con «Cualquier usuario», quien tenga la dirección **y** la clave podría leer y añadir datos. No las compartas.

## 2. Instalar en el iPhone

1. Abre la dirección del panel en Safari y elige **Compartir → Añadir a pantalla de inicio**.
2. Ábrelo desde el icono, entra en **Ajustes** (arriba a la derecha) y pega la dirección y la clave.
3. Si quieres el botón de Entreno, pega también la dirección `/exec` de esa aplicación.

**Con enlace de instalación.** Si abres `…/panel/#c=…` y añades esa página a la pantalla de inicio, el icono ya nace conectado. Lo que va detrás de `#c=` es `{"url","token","entrenoUrl"}` en base64url, así que contiene la clave: no lo compartas ni lo subas al repositorio. Nunca sustituye una conexión ya guardada. En **Dirección del script** también vale pegar el enlace completo con la clave.

Hazlo desde el icono, no desde Safari: iOS guarda los datos de cada uno por separado. Por eso el planificador puede pedirte conectar Google la primera vez que lo abras desde el panel.

## 3. Atajo de pasos y sueño

Una web no puede leer Apple Salud, así que lo hace un atajo. Los nombres de las acciones pueden cambiar un poco según tu versión de iOS.

En **Ajustes** del panel pulsa **Copiar enlace para Atajos**. Después, en la app **Atajos**, crea uno llamado **Enviar salud**:

1. **Buscar muestras de salud**. Tipo: *Pasos*. Filtro: *Fecha de inicio* está en los últimos *2 días*. **Agrupar por: Día**. Así no se suman dos veces los pasos del iPhone y del reloj.
2. **Repetir con cada** elemento del paso 1. Dentro, una acción **Texto**:
   `P|Fecha de inicio|Valor`
3. **Buscar muestras de salud**. Tipo: *Análisis del sueño*. El mismo filtro de *2 días*, sin agrupar.
4. **Repetir con cada** elemento del paso 3. Dentro, una acción **Texto**:
   `S|Fecha de inicio|Fecha de fin|Valor`
5. **Texto** con dos líneas: los *Resultados de la repetición* del paso 2 y, debajo, los del paso 4.
6. **Obtener contenido de URL**. Pega el enlace copiado. Método: **POST**. Cuerpo: **JSON**. Añade un campo de texto llamado `datos` con el *Texto* del paso 5.
7. **Mostrar resultado** con el *Contenido de la URL*.

En los pasos 2 y 4, `Fecha de inicio`, `Fecha de fin` y `Valor` no se escriben: son la variable **Elemento de repetición**; tócala y elige ese dato. En las fechas elige el formato **ISO 8601** con **Incluir hora ISO 8601** activado.

Ejecútalo una vez y permite el acceso a Salud. Debe salir algo como «Panel al día · 5240 pasos · 7 h 5 min de sueño». Si funciona, quita el paso 7.

### Que se envíe solo

**Atajos → Automatización → + → App**. Elige una app que abras varias veces al día, marca **Se abre** y **Ejecutar inmediatamente**, y selecciona **Enviar salud**.

No uses una hora fija: con el iPhone bloqueado, iOS no deja leer Salud. El panel muestra siempre a qué hora fue la última lectura.

## 4. Widget a página entera (iOS 27)

Una web no puede ser un widget, así que lo dibuja **Scriptable**, una app gratuita. Haz antes los pasos 1 y 2.

1. Instala [Scriptable](https://apps.apple.com/app/id1405459188) desde la App Store y actualízala: hace falta la versión 1.8.3 o posterior.
2. Copia [`widget/Cargador.js`](widget/Cargador.js), pulsa **+** en Scriptable, pégalo, pon tu dirección y tu clave arriba y llámalo **Panel**. Descarga el widget de esta web y guarda una copia, así que se actualiza solo. Si prefieres que no descargue código, pega en su lugar [`widget/Panel.js`](widget/Panel.js) entero.
3. Ejecútalo una vez. La conexión se guarda en el llavero del iPhone. Con `Panel.js` entero, te pide pegar el enlace que da **Copiar enlace para Atajos** en los Ajustes del panel.
4. En una página vacía de la pantalla de inicio: mantén pulsado, **Editar → Añadir widget → Scriptable**, elige el tamaño de página entera y añádelo.
5. Mantén pulsado el widget, **Editar widget**, y en **Script** elige **Panel**.

**+125 ml** y el vaso apuntan agua sin abrir nada; **Deshacer** aparece después. Las demás tarjetas abren el panel en Safari, que guarda sus ajustes aparte del icono: la primera vez tendrás que pegar allí la dirección y la clave.

El widget pide datos nuevos cada 20 minutos como mínimo, pero iOS decide cuándo. Las metas se cambian arriba del código. Con iOS 27.2 o posterior, `FONDO = 'transparente'` deja ver tu fondo de pantalla.

## Aspecto

El cielo cambia con la hora: noche, amanecer, día y atardecer. La transparencia de las tarjetas y el relieve se ajustan en **Ajustes**.

## Cómo calcula

- El sueño de una noche cuenta en el día en que te despiertas. No incluye «En la cama» ni los ratos despierto. Menos de 2 horas se considera siesta y no aparece.
- Las medias de sueño son de las últimas 14 noches y aparecen a partir de 3.
- Las medias semanales usan solo los días con datos. Agua y pasos no cuentan hoy.

## Pruebas

```bash
node --test panel/tests/panel.test.mjs
```
