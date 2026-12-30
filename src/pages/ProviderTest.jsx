import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Code2,
  RefreshCw,
  Server
} from "lucide-react";
import { getManifest } from "../services/aio/client.js";

export default function ProviderTest() {
  const [manifest, setManifest] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  const run = () => {
    setBusy(true);
    setError("");

    getManifest()
      .then(setManifest)
      .catch((err) => setError(err.message))
      .finally(() => setBusy(false));
  };

  useEffect(() => {
    run();
  }, []);

  return (
    <div className="inner-page">
      <div className="page-heading">
        <span className="eyebrow">DEVELOPER WORKSPACE</span>
        <h1>Provider test</h1>
        <p>
          Inspect the active AIO manifest and verify the same-origin proxy.
        </p>
      </div>

      <div className="provider-status-card">
        <div className="provider-icon">
          <Server size={22} />
        </div>

        <div className="provider-info">
          <b>AIO Metadata</b>
          <small>Primary metadata and catalog provider</small>
        </div>

        <span
          className={`status-pill ${manifest ? "ok" : "bad"}`}
        >
          {manifest ? (
            <>
              <CheckCircle2 size={14} /> Connected
            </>
          ) : busy ? (
            "Checking…"
          ) : (
            <>
              <CircleAlert size={14} /> Error
            </>
          )}
        </span>

        <button
          className="icon-button"
          onClick={run}
          aria-label="Refresh manifest"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {manifest && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <small>VERSION</small>
              <b>{manifest.version}</b>
            </div>

            <div className="stat-card">
              <small>RESOURCES</small>
              <b>{manifest.resources?.join(", ")}</b>
            </div>

            <div className="stat-card">
              <small>CATALOGS</small>
              <b>{manifest.catalogs?.length || 0}</b>
            </div>

            <div className="stat-card">
              <small>CONTENT TYPES</small>
              <b>{manifest.types?.length || 0}</b>
            </div>
          </div>

          <section className="manifest-section">
            <div className="section-heading">
              <h2>Declared catalogs</h2>
              <span>Read from live manifest</span>
            </div>

            <div className="manifest-table-wrap">
              <table className="manifest-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Catalog ID</th>
                    <th>Type</th>
                    <th>Page size</th>
                    <th>Home</th>
                  </tr>
                </thead>

                <tbody>
                  {manifest.catalogs?.map((catalog, index) => (
                    <tr
                      key={`${catalog.id}-${catalog.type}-${index}`}
                    >
                      <td>{catalog.name}</td>
                      <td>
                        <code>{catalog.id}</code>
                      </td>
                      <td>{catalog.type}</td>
                      <td>{catalog.pageSize || "—"}</td>
                      <td>{catalog.showInHome ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <details className="raw-details">
            <summary>
              <Code2 size={15} /> View full manifest JSON
            </summary>

            <pre>{JSON.stringify(manifest, null, 2)}</pre>
          </details>
        </>
      )}

      <div className="provider-note">
        IMDb is only used for instant suggestions. All catalog and detail
        metadata shown by this app comes from AIO.
      </div>
    </div>
  );
}
