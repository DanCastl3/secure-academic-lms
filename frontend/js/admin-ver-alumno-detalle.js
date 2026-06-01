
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
            window.location.href = 'cambiar-contrasena-forzado.html'; // PENDIENTE DE CREAR
            return true;
        }

        return false;
    }


    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html';
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const matricula = urlParams.get('matricula');
    if (!matricula) {
        alert('Matrícula no especificada. Volviendo a la lista.');
        window.location.href = 'admin-ver-alumnos.html';
        return;
    }

    const detailFields = {
        'detail-email': 'email', 'detail-carrera': 'nombre_carrera', 'detail-dependencia': 'nombre_dependencia',
        'detail-curp': 'curp', 'detail-genero': 'genero', 'detail-telefono': 'telefono',
        'detail-celular': 'celular', 'detail-fec-nacimiento': 'fec_nacimiento',
        'detail-direccion': 'direccion',
    };
    const kardexBody = document.getElementById('kardex-detail-body');
    const editButton = document.getElementById('edit-button-redirect');
    const tabButtons = document.querySelectorAll('.tab-button');
    const alumnoMatriculaSpan = document.getElementById('alumno-matricula');
    const alumnoNombreCompletoSpan = document.getElementById('alumno-nombre-completo');
    const detailLocalidadSpan = document.getElementById('detail-localidad');


    async function cargarDetalles() {
        if (alumnoMatriculaSpan) alumnoMatriculaSpan.textContent = matricula;

        try {
            const response = await fetch(`http://localhost:3001/api/alumnos/${matricula}`, { headers: { 'Authorization': `Bearer ${token}` } });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || 'Error al cargar datos personales.');
            }
            const alumno = await response.json();
            mostrarDatosPersonales(alumno);
        } catch (error) {
            console.error("Error al cargar alumno:", error);
            if (alumnoNombreCompletoSpan && !error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                alumnoNombreCompletoSpan.textContent = `Error al cargar detalles: ${error.message}`;
                alumnoNombreCompletoSpan.style.color = 'red';
            }
        }

        try {
            const responseKardex = await fetch(`http://localhost:3001/api/kardex/${matricula}`, { headers: { 'Authorization': `Bearer ${token}` } });

            if (manejarErrorAutenticacion(responseKardex)) return;

            if (!responseKardex.ok) {
                const errorData = await responseKardex.json().catch(() => ({}));
                throw new Error(errorData.error || 'Error al cargar calificaciones.');
            }
            const kardex = await responseKardex.json();
            mostrarKardex(kardex);
        } catch (error) {
            console.error("Error al cargar kardex:", error);
            if (kardexBody && !error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                kardexBody.innerHTML = `<tr><td colspan="3" style="color: red; text-align: center;">Error al cargar calificaciones: ${error.message}</td></tr>`;
            }
        }
    }

    function mostrarDatosPersonales(alumno) {
        const nombreCompleto = `${alumno.nombres || ''} ${alumno.ape_pat || ''} ${alumno.ape_mat || ''}`.trim();
        if (alumnoNombreCompletoSpan) alumnoNombreCompletoSpan.textContent = nombreCompleto || 'Nombre no disponible';
        for (const id in detailFields) {
            const fieldName = detailFields[id];
            const element = document.getElementById(id);
            if (element) {
                let value = alumno[fieldName];
                if (fieldName === 'genero') {
                    value = { 'M': 'Masculino', 'F': 'Femenino', 'O': 'Otro' }[value] || value;
                } else if (fieldName === 'fec_nacimiento' && value) {
                    value = new Date(value).toLocaleDateString('es-ES');
                }
                element.textContent = value || 'N/A';
            }
        }
        const localidad = [alumno.colonia, alumno.municipio, alumno.estado].filter(Boolean).join(', ');
        if (detailLocalidadSpan) detailLocalidadSpan.textContent = localidad || 'N/A';
    }

    function mostrarKardex(kardex) {
        if (!kardexBody) return;
        kardexBody.innerHTML = '';
        if (!Array.isArray(kardex)) {
            console.error("Respuesta inesperada de kardex:", kardex);
            kardexBody.innerHTML = '<tr><td colspan="3" style="color: red; text-align: center;">Error: Datos de calificaciones inválidos.</td></tr>';
            return;
        }
        if (kardex.length === 0) {
            kardexBody.innerHTML = '<tr><td colspan="3" style="text-align: center;">No hay calificaciones registradas.</td></tr>';
            return;
        }
        kardex.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${item.semestre ?? 'N/A'}</td><td>${item.materia_nombre ?? 'N/A'}</td><td>${item.calificacion ?? 'Pendiente'}</td>`;
            kardexBody.appendChild(tr);
        });
    }

    tabButtons.forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
            button.classList.add('active');
            const targetTab = document.getElementById(button.dataset.tab);
            if (targetTab) targetTab.classList.add('active');
        });
    });

    if (editButton) {
        editButton.addEventListener('click', () => {
            window.location.href = `admin-editar-alumno.html?matricula=${matricula}`;
        });
    } else {
        console.warn("Botón de editar ('edit-button-redirect') no encontrado.");
    }

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault(); localStorage.removeItem('token'); localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    } else {
        console.warn("Botón de logout ('logout-button-admin') no encontrado.");
    }

    cargarDetalles();
});