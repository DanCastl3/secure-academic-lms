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
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ALUMNO') {
        window.location.href = 'login.html';
        return;
    }
    const usuario = JSON.parse(usuarioString);

    const params = new URLSearchParams(window.location.search);
    const idTarea = params.get('id_tarea');

    if (!idTarea) {
        alert('Error: No se especificó una tarea.');
        window.location.href = 'index.html';
        return;
    }

    const nombreUsuarioSpan = document.getElementById("nombre-usuario");
    const tareaTitulo = document.getElementById("tarea-titulo");
    const tareaDescripcion = document.getElementById("tarea-descripcion");
    const tareaMateria = document.getElementById("tarea-materia");
    const tareaFechaLimite = document.getElementById("tarea-fecha-limite");

    const archivoProfesorContainer = document.getElementById("archivo-profesor-container");
    const archivoProfesorLink = document.getElementById("archivo-profesor-link");

    const deliveryStatusBox = document.getElementById("delivery-status-box");

    const entregaForm = document.getElementById("entrega-form");
    const idTareaHidden = document.getElementById("id_tarea_hidden");
    const entregaFeedback = document.getElementById("entrega-feedback");

    if (nombreUsuarioSpan) nombreUsuarioSpan.textContent = usuario.username;
    if (idTareaHidden) idTareaHidden.value = idTarea; 

    async function cargarDetalleTarea() {
        try {
            const response = await fetch(`http://localhost:3001/api/tarea/detalle/${idTarea}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (manejarErrorAutenticacion(response)) return;
            if (!response.ok) throw new Error('No se pudo cargar la tarea.');

            const data = await response.json();

            const fechaLimite = new Date(data.tarea.fecha_limite);
            if (tareaTitulo) tareaTitulo.textContent = data.tarea.titulo;
            if (tareaDescripcion) tareaDescripcion.textContent = data.tarea.descripcion || 'Sin descripción.';
            if (tareaMateria) tareaMateria.textContent = data.tarea.nombre_materia;
            if (tareaFechaLimite) tareaFechaLimite.textContent = fechaLimite.toLocaleString('es-ES');

            if (data.tarea.ruta_archivo_maestro) {
                const rutaArchivo = `http://localhost:3001/${data.tarea.ruta_archivo_maestro.replace(/\\/g, '/')}`;
                if (archivoProfesorLink) archivoProfesorLink.href = rutaArchivo;
                if (archivoProfesorContainer) archivoProfesorContainer.style.display = 'block';
            }

            const ahora = new Date();
            let entregaCerradaPorFecha = (ahora > fechaLimite);
            let entregaYaHecha = (data.entrega !== null); 

            if (entregaYaHecha) {
                const fechaEntrega = new Date(data.entrega.fecha_entrega).toLocaleString('es-ES');
                let estadoHTML = `
                    <strong>Tu Entrega (Realizada el ${fechaEntrega}):</strong><br>
                    Archivo: ${data.entrega.ruta_archivo_alumno.split('-').pop()}
                `;

                if (data.entrega.calificacion_obtenida !== null) {
                    estadoHTML += `<br><strong>Calificación: ${data.entrega.calificacion_obtenida} / ${data.tarea.puntos_max}</strong>`;
                } else {
                    estadoHTML += `<br><em>Pendiente de calificar.</em>`;
                }

                if (deliveryStatusBox) {
                    deliveryStatusBox.innerHTML = estadoHTML;
                    deliveryStatusBox.className = 'delivery-status status-delivered';
                    deliveryStatusBox.style.display = 'block';
                }
            } else {
                if (entregaCerradaPorFecha) {
                    if (deliveryStatusBox) {
                        deliveryStatusBox.textContent = 'La fecha límite para esta tarea ha pasado. Ya no puedes realizar entregas.';
                        deliveryStatusBox.className = 'delivery-status status-error';
                        deliveryStatusBox.style.display = 'block';
                    }
                } else {
                    if (deliveryStatusBox) {
                        deliveryStatusBox.textContent = 'Aún no has entregado esta tarea.';
                        deliveryStatusBox.className = 'delivery-status status-pending';
                        deliveryStatusBox.style.display = 'block';
                    }
                }
            }

           
            if (entregaCerradaPorFecha || entregaYaHecha) {
                if (entregaForm) entregaForm.style.display = 'none'; 
            } else {
                if (entregaForm) entregaForm.style.display = 'block'; 
            }


        } catch (error) {
            console.error("Error al cargar detalle:", error);
            if (tareaTitulo) tareaTitulo.textContent = "Error al cargar la tarea";
            if (tareaDescripcion) tareaDescripcion.textContent = error.message;
        }
    }
    cargarDetalleTarea();

    entregaForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        entregaFeedback.textContent = 'Subiendo archivo...';
        entregaFeedback.className = 'feedback-text';

        const formData = new FormData(entregaForm);

        try {
            const response = await fetch('http://localhost:3001/api/alumno/entregar-tarea', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });

            if (manejarErrorAutenticacion(response)) return;

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || 'Error del servidor.');
            }

            entregaFeedback.textContent = result.mensaje;
            entregaFeedback.className = 'feedback-text success';

            await cargarDetalleTarea();

        } catch (error) {
            console.error('Error al subir entrega:', error);
            entregaFeedback.textContent = error.message;
            entregaFeedback.className = 'feedback-text error';
        }
    });

    const logoutBtn = document.getElementById('logout-button-tarea');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});