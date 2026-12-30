import { Link } from "react-router-dom";
export default function NotFound(){return <div className="empty-state"><h1>404</h1><p>This page does not exist.</p><Link className="primary-button" to="/">Back to discover</Link></div>}
