/**
 * VideoAnalysisRegistry.ts
 *
 * Namespace for the @openlyceum/keystone video-analysis engine. The engine is shared by every
 * Direct Measurement Video sim, so it registers its colours and constants under its own namespace
 * instead of the host sim's.
 */
import { Namespace } from "scenerystack/phet-core";

const VideoAnalysisNamespace = new Namespace("video-analysis");

export default VideoAnalysisNamespace;
