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
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html';
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const cveProfesor = urlParams.get('cve');
    if (!cveProfesor) {
        alert('Clave de profesor no especificada.');
        window.location.href = 'admin-ver-profesores.html';
        return;
    }

    const detailFields = {
        'detail-email': 'email', 'detail-dependencia': 'nombre_dependencia', 'detail-telefono': 'telefono'
    };
    const gruposBody = document.getElementById('grupos-detail-body');
    const editButton = document.getElementById('edit-button-redirect');
    const tabButtons = document.querySelectorAll('.tab-button');
    const profesorNombreCompletoSpan = document.getElementById('profesor-nombre-completo');
    const profesorCveSpan = document.getElementById('profesor-cve');


    async function cargarDetalles() {
        if (profesorCveSpan) profesorCveSpan.textContent = cveProfesor;

        try {
            const response = await fetch(`http://localhost:3001/api/profesores/${cveProfesor}`, { headers: { 'Authorization': `Bearer ${token}` } });

            if (manejarErrorAutenticacion(response)) return;

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.error || 'Error al cargar datos personales del profesor.');
            }
            const profesor = await response.json();
            mostrarDatosPersonales(profesor);
        } catch (error) {
            console.error("Error al cargar profesor:", error);
            if (profesorNombreCompletoSpan && !error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                profesorNombreCompletoSpan.textContent = `Error al cargar detalles: ${error.message}`;
                profesorNombreCompletoSpan.style.color = 'red';
            }
        }

        try {
            const responseGrupos = await fetch(`http://localhost:3001/api/profesores/${cveProfesor}/grupos`, { headers: { 'Authorization': `Bearer ${token}` } });

            if (manejarErrorAutenticacion(responseGrupos)) return;

            if (!responseGrupos.ok) {
                const errorData = await responseGrupos.json().catch(() => ({}));
                throw new Error(errorData.error || 'Error al cargar grupos asignados.');
            }
            const grupos = await responseGrupos.json();
            mostrarGrupos(grupos);
        } catch (error) {
            console.error("Error al cargar grupos:", error);
            if (gruposBody && !error.message.includes('401') && !error.message.includes('403') && !error.message.includes('412')) {
                gruposBody.innerHTML = `<tr><td colspan="4" style="color: red; text-align: center;">Error al cargar grupos asignados: ${error.message}</td></tr>`;
            }
        }
    }

    function mostrarDatosPersonales(profesor) {
        const nombreCompleto = `${profesor.nombre || ''} ${profesor.ape_pat || ''} ${profesor.ape_mat || ''}`.trim();
        if (profesorNombreCompletoSpan) profesorNombreCompletoSpan.textContent = nombreCompleto || 'Nombre no disponible';

        for (const id in detailFields) {
            const fieldName = detailFields[id];
            const element = document.getElementById(id);
            if (element) {
                element.textContent = profesor[fieldName] || 'N/A';
            }
        }
    }

    function mostrarGrupos(grupos) {
        if (!gruposBody) return;
        gruposBody.innerHTML = '';
        if (!Array.isArray(grupos)) {
            console.error("Respuesta inesperada de grupos:", grupos);
            gruposBody.innerHTML = '<tr><td colspan="4" style="color: red; text-align: center;">Error: Datos de grupos inválidos.</td></tr>';
            return;
        }
        if (grupos.length === 0) {
            gruposBody.innerHTML = '<tr><td colspan="4" style="text-align: center;">Este profesor no tiene grupos asignados.</td></tr>';
            return;
        }
        grupos.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${item.cve_grupo ?? 'N/A'}</td>
                <td>${item.materia_nombre ?? 'N/A'}</td>
                <td>${item.nombre_carrera ?? 'N/A'}</td>
                <td>${item.nombre_dependencia ?? 'N/A'}</td>
            `;
            gruposBody.appendChild(tr);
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
            window.location.href = `admin-editar-profesor.html?cve=${cveProfesor}`;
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