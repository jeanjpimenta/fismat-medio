# FisMat Médio App Suite

Central oficial de aplicativos e ferramentas educacionais de **Física** e **Matemática** para o **Ensino Médio**, construída com **Tauri v2 (Rust + React/TypeScript)** e inspirada na arquitetura modular do [ForjaTeX Suite](https://github.com/jeanjpimenta/forjatex-suite) e do ArtCraft Launcher.

## Download (Windows) — Última Versão

Baixe o instalador `.msi` oficial do **FisMat Medio Hub** na última versão disponível:

- **Download direto (Windows 64-bit `.msi`):** [FisMat-Medio-Hub-latest-x64.msi](https://github.com/jeanjpimenta/fismat-medio/releases/latest/download/FisMat-Medio-Hub-latest-x64.msi)
- **Página da última Release (notas de versão e `SHA256SUMS.txt`):** [Última Release](https://github.com/jeanjpimenta/fismat-medio/releases/latest)
- **Todas as Releases:** [github.com/jeanjpimenta/fismat-medio/releases](https://github.com/jeanjpimenta/fismat-medio/releases)

> Após instalar o **FisMat Medio Hub**, você poderá descobrir, instalar, atualizar e abrir os aplicativos da suíte diretamente pelo launcher.

## Estrutura do Repositório

```text
fismat-medio/
├── suite/                  # Hub central ("FisMat Medio Hub") — detecta, instala e atualiza apps
├── apps/                   # Aplicativos individuais de Física e Matemática (em construção)
├── suite-manifest.json     # Catálogo público (Schema v2) consumido pelo Hub sem rate-limit
└── .github/workflows/      # CI/CD automatizado para build e publicação de instaladores .msi
```

## Como funciona a distribuição

1. **Zero rate-limit:** o Hub lê diretamente o `suite-manifest.json` público (com cache `ETag`) em vez de consultar a API REST do GitHub.
2. **Adoção automática:** o backend em Rust consulta o Registro do Windows (`Uninstall`) para reconhecer aplicativos já instalados manualmente via `.msi`.
3. **Integridade garantida:** todo instalador `.msi` baixado pelo Hub tem seu hash `SHA-256` validado antes de executar o Windows Installer (`msiexec /passive`).

## Desenvolvimento Local (Hub)

```bash
cd suite
npm install
npm run dev
```

Para gerar o executável/instalador Windows `.msi` localmente:

```bash
cd suite
npm run tauri build -- --bundles msi
```

## Publicação de Releases

Ao criar e enviar uma tag `v*` (por exemplo, `git tag v0.1.0 && git push origin v0.1.0`), o workflow `.github/workflows/release-suite.yml` compila automaticamente os instaladores `.msi` no `windows-latest`, gera `SHA256SUMS.txt` e `suite-manifest.json` atualizado, e publica a Release no GitHub.

## Licença

Distribuído sob a licença presente em [LICENSE](LICENSE).
