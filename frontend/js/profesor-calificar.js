document.addEventListener("DOMContentLoaded", () => {

    function manejarErrorAutenticacion(response) {
        if (response.status === 401 || response.status === 403) {
            console.error("Sesión expirada. Redirigiendo al login.");
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
            return true;
        }
        if (response.status === 412) {
            console.error("Cambio de contraseña forzado.");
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
    const cveGrupo = params.get('cve_grupo');

    if (!cveGrupo) {
        alert('Error: No se especificó un grupo para calificar.');
        window.location.href = 'profesor-dashboard.html';
        return;
    }

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const materiaNombre = document.getElementById("materia-nombre");
    const alumnosTbody = document.getElementById("alumnos-tbody");
    const globalFeedback = document.getElementById("global-feedback");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;

    async function cargarAlumnosDelGrupo() {
        try {
            const response = await fetch(`http://localhost:3001/api/profesor/grupo/${cveGrupo}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'No se pudo cargar la lista de alumnos.');
            }

            const data = await response.json();

            if (materiaNombre) materiaNombre.textContent = `${data.grupoInfo.nombre_materia} (${data.grupoInfo.nombre_carrera})`;

            alumnosTbody.innerHTML = '';
            if (data.alumnos.length === 0) {
                alumnosTbody.innerHTML = `<tr><td colspan="3" style="text-align: center;">No hay alumnos inscritos en este grupo.</td></tr>`;
                return;
            }

            data.alumnos.forEach(alumno => {
                const tr = document.createElement('tr');

                const calificacionHtml = `
                    <input 
                        type="number" 
                        class="calificacion-input"
                        value="${alumno.calificacion || ''}" 
                        data-kardex-id="${alumno.cve_kardex}"
                        min="0" max="100" step="0.01">
                    <button class="action-btn btn-guardar-calif" data-kardex-id="${alumno.cve_kardex}">Guardar</button>
                `;

                tr.innerHTML = `
                    <td>${alumno.matricula}</td>
                    <td>${alumno.nombre_completo}</td>
                    <td style="text-align: center;">${calificacionHtml}</td>
                `;
                alumnosTbody.appendChild(tr);
            });

            addEventListenersToSaveButtons();

        } catch (error) {
            console.error("Error al cargar alumnos:", error);
            if (alumnosTbody) alumnosTbody.innerHTML = `<tr><td colspan="3" style="color: red; text-align: center;">${error.message}</td></tr>`;
        }
    }

    function addEventListenersToSaveButtons() {
        const saveButtons = document.querySelectorAll('.btn-guardar-calif');
        saveButtons.forEach(button => {
            button.addEventListener('click', async (event) => {
                event.preventDefault();
                const idKardex = event.target.dataset.kardexId;
                const input = document.querySelector(`.calificacion-input[data-kardex-id="${idKardex}"]`);
                const calificacion = input.value;

                if (calificacion === '' || calificacion === null) {
                    alert('Por favor, ingrese una calificación.');
                    return;
                }

                globalFeedback.textContent = 'Guardando...';
                globalFeedback.className = 'feedback-text';

                try {
                    const response = await fetch('http://localhost:3001/api/profesor/calificar-kardex', {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            cve_kardex: idKardex,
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

    cargarAlumnosDelGrupo();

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