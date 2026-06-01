document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada o inválida. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error("Cambio de contraseña forzado. Redirigiendo a pantalla de cambio.");
            window.location.href = 'cambiar-contrasena-forzado.html';
            return true;
        }
        return false;
    }

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'PROFESOR') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);

    const params = new URLSearchParams(window.location.search);
    const idTarea = params.get('id_tarea');

    if (!idTarea) {
        alert('Error: No se especificó una tarea para calificar.');
        window.location.href = 'profesor-ver-tareas.html';
        return;
    }

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const tareaTitulo = document.getElementById("tarea-titulo");
    const materiaNombre = document.getElementById("materia-nombre");
    const puntosMax = document.getElementById("puntos-max");
    const entregasTbody = document.getElementById("entregas-tbody");
    const globalFeedback = document.getElementById("global-feedback");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarEntregas() {
        try {
            const response = await fetch(`http://localhost:3001/api/profesor/tarea-entregas/${idTarea}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'No se pudo cargar la lista de entregas.');
            }

            const data = await response.json();

            if (tareaTitulo) tareaTitulo.textContent = data.infoTarea.titulo;
            if (materiaNombre) materiaNombre.textContent = data.infoTarea.nombre_materia;
            if (puntosMax) puntosMax.textContent = parseFloat(data.infoTarea.puntos_max).toFixed(2);

            entregasTbody.innerHTML = '';
            if (data.entregas.length === 0) {
                entregasTbody.innerHTML = `<tr><td colspan="4" style="text-align: center;">No hay alumnos inscritos en este grupo.</td></tr>`;
                return;
            }

            data.entregas.forEach(entrega => {
                const tr = document.createElement('tr');

                let entregaHtml = '';
                let calificacionHtml = '';

                if (entrega.id_entrega) {
                    const rutaArchivo = `http://localhost:3001/${entrega.ruta_archivo_alumno.replace(/\\/g, '/')}`;
                    const nombreArchivo = entrega.ruta_archivo_alumno.split('-').pop();

                    entregaHtml = `<a href="${rutaArchivo}" target="_blank" class="download-link" style="font-size: 0.9em;">${nombreArchivo}</a>`;

                    calificacionHtml = `
                        <input 
                            type="number" 
                            class="calificacion-input"
                            value="${entrega.calificacion_obtenida || ''}" 
                            data-entrega-id="${entrega.id_entrega}"
                            min="0" max="100" step="0.01">
                        <button class="action-btn btn-guardar-calif" data-entrega-id="${entrega.id_entrega}">Guardar</button>
                    `;
                } else {
                    entregaHtml = `<span style="color: #888; font-style: italic;">Sin entrega</span>`;
                    calificacionHtml = `<input type="number" class="calificacion-input" disabled>`;
                }

                tr.innerHTML = `
                    <td>${entrega.matricula}</td>
                    <td>${entrega.nombre_completo}</td>
                    <td>${entregaHtml}</td>
                    <td style="text-align: center;">${calificacionHtml}</td>
                `;
                entregasTbody.appendChild(tr);
            });

            addEventListenersToSaveButtons();

        } catch (error) {
            console.error("Error al cargar entregas:", error);
            if (entregasTbody) entregasTbody.innerHTML = `<tr><td colspan="4" style="color: red; text-align: center;">${error.message}</td></tr>`;
        }
    }

    function addEventListenersToSaveButtons() {
        const saveButtons = document.querySelectorAll('.btn-guardar-calif');
        saveButtons.forEach(button => {
            button.addEventListener('click', async (event) => {
                event.preventDefault();
                const idEntrega = event.target.dataset.entregaId;
                const input = document.querySelector(`.calificacion-input[data-entrega-id="${idEntrega}"]`);
                const calificacion = input.value;

                if (calificacion === '' || calificacion === null) {
                    alert('Por favor, ingrese una calificación.');
                    return;
                }

                globalFeedback.textContent = 'Guardando...';
                globalFeedback.className = 'feedback-text';

                try {
                    const response = await fetch('http://localhost:3001/api/profesor/calificar-entrega', {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            id_entrega: idEntrega,
                            calificacion: calificacion
                        })
                    });

                    if (manejarErrorAutenticacion(response)) return;

                    const result = await response.json();

                    if (!response.ok) {
                        throw new Error(result.error || 'Error del servidor.');
                    }

                    globalFeedback.textContent = result.mensaje;
                    globalFeedback.className = 'feedback-text success';

                } catch (error) {
                    console.error('Error al guardar calificación:', error);
                    globalFeedback.textContent = error.message;
                    globalFeedback.className = 'feedback-text error';
                }
            });
        });
    }

    cargarEntregas();

    const logoutBtn = document.getElementById('logout-button-calificar');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});